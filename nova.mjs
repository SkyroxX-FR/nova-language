#!/usr/bin/env node
// Nova: a small, dependency-free interpreter prototype.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { isDeepStrictEqual } from 'node:util';

const NOVA_HOME = path.dirname(fileURLToPath(import.meta.url));
const VERSION = '0.10.0';
let previousNovaDirectory = null;

async function resolveInputFile(input) {
  const local = path.resolve(process.cwd(), input);
  try { if ((await fs.stat(local)).isFile()) return local; } catch {}
  const bundled = path.resolve(NOVA_HOME, input);
  try { if ((await fs.stat(bundled)).isFile()) return bundled; } catch {}
  return local;
}

function expandNovaPath(input) {
  let value = String(input);
  if (value === '~') value = os.homedir();
  else if (value.startsWith('~/') || value.startsWith('~\\')) value = path.join(os.homedir(), value.slice(2));
  if (process.platform === 'win32') value = value.replace(/%([^%]+)%/g, (whole, name) => process.env[name] ?? whole);
  return value;
}
function resolveNovaPath(input = '.') { return path.resolve(expandNovaPath(input)); }

function changeNovaDirectory(target = null) {
  const current = process.cwd();
  if (target == null || String(target) === '') return current;
  const destination = target != null && String(target) === '-'
    ? previousNovaDirectory
    : resolveNovaPath(target);
  if (!destination) throw new NovaError('Aucun dossier precedent. Utilise cd("dossier") avant cd("-").');
  process.chdir(destination);
  previousNovaDirectory = current;
  return process.cwd();
}

function moveNovaUp(levels = 1) {
  if (!Number.isInteger(levels) || levels < 0 || levels > 1000) throw new NovaError('up attend un nombre de niveaux entre 0 et 1000');
  const current = process.cwd();
  for (let i = 0; i < levels; i++) { const parent = path.dirname(process.cwd()); if (parent === process.cwd()) break; process.chdir(parent); }
  if (process.cwd() !== current) previousNovaDirectory = current;
  return process.cwd();
}

async function listDirectory(target = '.', details = false) {
  const directory = resolveNovaPath(target);
  const entries = (await fs.readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  if (!details) return entries.map(entry => entry.name);
  return Promise.all(entries.map(async entry => {
    let size = null;
    if (entry.isFile()) { try { size = (await fs.stat(path.join(directory, entry.name))).size; } catch {} }
    return { name: entry.name, type: entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : 'other', size };
  }));
}

function displayDirectoryEntries(entries, details = false) {
  if (!entries.length) { console.log('(dossier vide)'); return; }
  for (const entry of entries) {
    const name = entry.type === 'directory' ? entry.name + path.sep : entry.name;
    console.log((entry.type === 'directory' ? '[DOSSIER] ' : '          ') + name + (details && entry.size != null ? `  ${entry.size} octets` : ''));
  }
}

async function directoryTree(target = '.', maxDepth = 2) {
  if (!Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > 10) throw new NovaError('tree attend une profondeur entre 0 et 10');
  const root = resolveNovaPath(target);
  if (!(await fs.stat(root)).isDirectory()) throw new NovaError('tree attend un dossier');
  const lines = [path.basename(root) || root]; let visited = 0;
  async function visit(directory, prefix, depth) {
    if (depth >= maxDepth) return;
    const entries = (await fs.readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    for (let index = 0; index < entries.length; index++) {
      if (visited >= 2000) { lines.push(prefix + '└── … (limite de 2000 elements)'); return; }
      const entry = entries[index], last = index === entries.length - 1;
      lines.push(prefix + (last ? '└── ' : '├── ') + entry.name + (entry.isDirectory() ? path.sep : ''));
      visited++;
      if (entry.isDirectory()) await visit(path.join(directory, entry.name), prefix + (last ? '    ' : '│   '), depth + 1);
    }
  }
  await visit(root, '', 0);
  return lines.join('\n');
}

class NovaError extends Error {
  constructor(message, token) {
    const where = token ? ` at ${token.line}:${token.column}` : '';
    super(`${message}${where}`);
    this.name = 'NovaError';
    this.token = token ?? null;
  }
}

class Lexer {
  constructor(source) { this.source = source; this.i = 0; this.line = 1; this.column = 1; this.tokens = []; }
  peek(n = 0) { return this.source[this.i + n] ?? ''; }
  take() { const c = this.peek(); this.i++; if (c === '\n') { this.line++; this.column = 1; } else this.column++; return c; }
  add(type, value, line = this.line, column = this.column) { this.tokens.push({ type, value, line, column }); }
  scanString(formatted, line, column) {
    const quote = this.take(); let value = '', parts = [];
    const addText = () => { if (value) { parts.push({ kind: 'text', value }); value = ''; } };
    while (this.peek() && this.peek() !== quote) {
      if (formatted && this.peek() === '{' && this.peek(1) === '{') { this.take(); this.take(); value += '{'; continue; }
      if (formatted && this.peek() === '}' && this.peek(1) === '}') { this.take(); this.take(); value += '}'; continue; }
      if (formatted && this.peek() === '}') throw new NovaError('Accolade « } » seule dans une chaîne formatée (écris }} pour l’afficher)', { line: this.line, column: this.column });
      if (formatted && this.peek() === '{') {
        this.take(); addText(); let expression = '', depth = 1, innerQuote = '', escaped = false;
        while (this.peek() && depth > 0) {
          const c = this.take();
          if (innerQuote) {
            expression += c;
            if (escaped) escaped = false;
            else if (c === '\\') escaped = true;
            else if (c === innerQuote) innerQuote = '';
          } else if (c === '"' || c === "'") { innerQuote = c; expression += c; }
          else if (c === '{') { depth++; expression += c; }
          else if (c === '}') { depth--; if (depth) expression += c; }
          else expression += c;
        }
        if (depth) throw new NovaError('Expression non terminée dans la chaîne formatée', { line, column });
        if (!expression.trim()) throw new NovaError('Expression vide dans une chaîne formatée', { line, column });
        parts.push({ kind: 'expression', source: expression });
        continue;
      }
      if (this.peek() === '\\') {
        this.take(); const e = this.take(); value += ({ n: '\n', r: '\r', t: '\t', '\\': '\\', '"': '"', "'": "'" })[e] ?? e;
      } else value += this.take();
    }
    if (!this.peek()) throw new NovaError('Chaîne non terminée', { line, column });
    this.take();
    if (!formatted) { this.add('string', value, line, column); return; }
    addText(); this.add('template', parts, line, column);
  }
  scan() {
    while (this.i < this.source.length) {
      const c = this.peek();
      if (/\s/.test(c)) { this.take(); continue; }
      const line = this.line, column = this.column;
      if ((c === '/' && this.peek(1) === '/') || c === '#') { while (this.peek() && this.peek() !== '\n') this.take(); continue; }
      if ((c === 'f' || c === 'F') && (this.peek(1) === '"' || this.peek(1) === "'")) { this.take(); this.scanString(true, line, column); continue; }
      if (c === '"' || c === "'") { this.scanString(false, line, column); continue; }
      if (/[0-9]/.test(c)) {
        let value = this.take(); while (/[0-9]/.test(this.peek())) value += this.take();
        if (this.peek() === '.' && /[0-9]/.test(this.peek(1))) { value += this.take(); while (/[0-9]/.test(this.peek())) value += this.take(); }
        this.add('number', Number(value), line, column); continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let value = this.take(); while (/[A-Za-z0-9_]/.test(this.peek())) value += this.take();
        this.add('identifier', value, line, column); continue;
      }
      const pair = c + this.peek(1);
      if (['==', '!=', '<=', '>=', '&&', '||', '->', '**', '//'].includes(pair)) { this.take(); this.take(); this.add('operator', pair, line, column); continue; }
      if ('+-*/%!=<>'.includes(c)) { this.take(); this.add('operator', c, line, column); continue; }
      if ('(){}[],;.:'.includes(c)) { this.take(); this.add('punctuation', c, line, column); continue; }
      throw new NovaError(`Caractère inattendu « ${c} »`, { line, column });
    }
    this.add('eof', '', this.line, this.column); return this.tokens;
  }
}

class Parser {
  constructor(tokens) { this.t = tokens; this.i = 0; }
  peek() { return this.t[this.i]; }
  at(value) { return this.peek().value === value; }
  take() { return this.t[this.i++]; }
  match(value) { if (this.at(value)) { this.take(); return true; } return false; }
  expect(value) { if (!this.at(value)) throw new NovaError(`« ${value} » attendu`, this.peek()); return this.take(); }
  identifier() { const t = this.peek(); if (t.type !== 'identifier') throw new NovaError('Nom attendu', t); return this.take(); }
  program() { const body = []; while (this.peek().type !== 'eof') body.push(this.statement()); return body; }
  block() { this.expect('{'); const body = []; while (!this.at('}') && this.peek().type !== 'eof') body.push(this.statement()); this.expect('}'); return body; }
  moduleSpecifier() {
    const token = this.take();
    if (token.type === 'string') return { source: token.value, token };
    if (token.type !== 'identifier') throw new NovaError('Nom de module attendu', token);
    let source = token.value;
    while (this.match('.')) source += `.${this.identifier().value}`;
    return { source, token };
  }
  statement() {
    const start = this.peek();
    if (this.match(';')) return { kind: 'empty', token: start };
    if (this.match('import')) {
      if (this.match('{')) {
        const names = []; if (!this.at('}')) do { names.push(this.identifier().value); } while (this.match(','));
        this.expect('}'); this.expect('from'); const { source } = this.moduleSpecifier(); this.match(';');
        return { kind: 'import', names, source, token: start };
      }
      const { source } = this.moduleSpecifier();
      const alias = this.match('as') ? this.identifier().value : source.split(/[/.]/).filter(Boolean).at(-1).replace(/\.nova$/, '');
      this.match(';');
      return { kind: 'import', names: null, alias, source, namespace: true, token: start };
    }
    if (this.match('from')) {
      const { source } = this.moduleSpecifier(); this.expect('import');
      const names = []; do { const imported = this.identifier(); const alias = this.match('as') ? this.identifier().value : imported.value; names.push({ name: imported.value, alias, token: imported }); } while (this.match(','));
      this.match(';'); return { kind: 'import', names, source, token: start };
    }
    if (this.match('export')) { const declaration = this.statement(); if (!['function', 'declare'].includes(declaration.kind)) throw new NovaError('export doit précéder une fonction ou une variable', start); declaration.exported = true; return declaration; }
    if (this.match('let') || this.match('var')) { const mutable = this.t[this.i - 1].value === 'var'; const name = this.identifier(); const type = this.match(':') ? this.typeName() : null; this.expect('='); const value = this.expression(); this.match(';'); return { kind: 'declare', name: name.value, type, mutable, value, token: start }; }
    if (this.match('async')) { this.expect('fn'); return this.functionDecl(true, start); }
    if (this.match('fn')) return this.functionDecl(false, start);
    if (this.match('return')) { const value = this.at(';') || this.at('}') ? null : this.expression(); this.match(';'); return { kind: 'return', value, token: start }; }
    if (this.match('break')) { this.match(';'); return { kind: 'break', token: start }; }
    if (this.match('continue')) { this.match(';'); return { kind: 'continue', token: start }; }
    if (this.match('if')) { this.expect('('); const test = this.expression(); this.expect(')'); const yes = this.block(); const no = this.match('else') ? (this.at('if') ? [this.statement()] : this.block()) : []; return { kind: 'if', test, yes, no, token: start }; }
    if (this.match('while')) { this.expect('('); const test = this.expression(); this.expect(')'); return { kind: 'while', test, body: this.block(), token: start }; }
    if (this.match('for')) { this.expect('('); const mutable = this.match('var'); if (!mutable) this.match('let'); const name = this.identifier(); this.expect('in'); const iterable = this.expression(); this.expect(')'); return { kind: 'for', name: name.value, mutable, iterable, body: this.block(), token: start }; }
    if (this.match('{')) { this.i--; return { kind: 'block', body: this.block(), token: start }; }
    const expr = this.expression(); this.match(';'); return { kind: 'expression', expr, token: start };
  }
  typeName() {
    const raw = this.identifier().value;
    const aliases = { int: 'number', float: 'number', str: 'string', dict: 'object', None: 'null' };
    const base = aliases[raw] ?? raw;
    if (!['number', 'string', 'bool', 'null', 'list', 'object', 'any', 'void'].includes(base)) throw new NovaError(`Type inconnu « ${raw} »`, this.t[this.i - 1]);
    if (base === 'list' && this.match('<')) { const inner = this.typeName(); this.expect('>'); return `list<${inner}>`; }
    if (base === 'void' && this.at('<')) throw new NovaError('void ne peut pas avoir de paramètre', this.peek());
    return base;
  }
  parameters() {
    this.expect('('); const params = []; let sawDefault = false;
    if (!this.at(')')) do {
      const name = this.identifier(); const type = this.match(':') ? this.typeName() : null;
      const defaultValue = this.match('=') ? this.expression() : null;
      if (defaultValue) sawDefault = true;
      else if (sawDefault) throw new NovaError('Un paramètre obligatoire ne peut pas suivre un paramètre avec valeur par défaut', name);
      params.push({ name: name.value, type, defaultValue, token: name });
    } while (this.match(','));
    this.expect(')'); return params;
  }
  functionDecl(async, token) { const name = this.identifier(); const params = this.parameters(); const returnType = this.match('->') ? this.typeName() : null; return { kind: 'function', name: name.value, params, returnType, async, body: this.block(), token }; }
  expression() { return this.assignment(); }
  assignment() { const left = this.binary(0); if (this.match('=')) { if (!['variable', 'index', 'property'].includes(left.kind)) throw new NovaError('Cible d’affectation invalide', left.token); return { kind: 'assign', target: left, value: this.assignment(), token: left.token }; } return left; }
  binary(min) {
    const precedence = { 'or': 1, '||': 1, 'and': 2, '&&': 2, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, 'in': 4, 'not in': 4, '+': 5, '-': 5, '*': 6, '/': 6, '//': 6, '%': 6, '**': 7 };
    let left = this.unary();
    while (true) {
      const opValue = this.at('not') && this.t[this.i + 1]?.value === 'in' ? 'not in' : this.peek().value;
      const p = precedence[opValue]; if (p === undefined || p < min) break;
      const op = this.take(); if (opValue === 'not in') this.take();
      const right = this.binary(p + (opValue === '**' ? 0 : 1)); left = { kind: 'binary', op: opValue, left, right, token: op };
    }
    return left;
  }
  unary() { if (this.at('!') || this.at('-') || this.at('await') || this.at('not')) { const op = this.take(); return { kind: op.value === 'await' ? 'await' : 'unary', op: op.value === 'not' ? '!' : op.value, value: this.unary(), token: op }; } return this.postfix(); }
  postfix() {
    let expr = this.primary();
    while (true) {
      if (this.match('(')) { const args = []; if (!this.at(')')) do { args.push(this.expression()); } while (this.match(',')); this.expect(')'); expr = { kind: 'call', callee: expr, args, token: expr.token }; }
      else if (this.match('[')) { const index = this.expression(); this.expect(']'); expr = { kind: 'index', object: expr, index, token: expr.token }; }
      else if (this.match('.')) { const key = this.identifier(); expr = { kind: 'property', object: expr, key: key.value, token: key }; }
      else break;
    }
    return expr;
  }
  primary() {
    const t = this.take();
    if (t.type === 'number' || t.type === 'string') return { kind: 'literal', value: t.value, token: t };
    if (t.type === 'template') {
      const parts = t.value.map(part => {
        if (part.kind === 'text') return part;
        const parser = new Parser(new Lexer(part.source).scan());
        const expression = parser.expression();
        if (parser.peek().type !== 'eof') throw new NovaError('Une chaîne formatée attend une seule expression par accolade', t);
        return { kind: 'expression', expression };
      });
      return { kind: 'template', parts, token: t };
    }
    if (t.type === 'identifier') {
      if (t.value === 'true' || t.value === 'false' || t.value === 'True' || t.value === 'False') return { kind: 'literal', value: t.value === 'true' || t.value === 'True', token: t };
      if (t.value === 'null' || t.value === 'None') return { kind: 'literal', value: null, token: t };
      if (t.value === 'fn') { const params = this.parameters(); const returnType = this.match('->') ? this.typeName() : null; return { kind: 'lambda', params, returnType, body: this.block(), token: t }; }
      return { kind: 'variable', name: t.value, token: t };
    }
    if (t.value === '(') { const e = this.expression(); this.expect(')'); return e; }
    if (t.value === '[') {
      if (this.at(']')) { this.take(); return { kind: 'array', items: [], token: t }; }
      const first = this.expression();
      if (this.match('for')) {
        const name = this.identifier(); this.expect('in'); const iterable = this.expression();
        const filter = this.match('if') ? this.expression() : null;
        this.expect(']'); return { kind: 'comprehension', name: name.value, iterable, value: first, filter, token: t };
      }
      const items = [first]; while (this.match(',')) { if (this.at(']')) break; items.push(this.expression()); }
      this.expect(']'); return { kind: 'array', items, token: t };
    }
    if (t.value === '{') { const entries = []; if (!this.at('}')) do { const key = this.peek(); if (key.type !== 'identifier' && key.type !== 'string') throw new NovaError('Clé d’objet attendue', key); this.take(); this.expect(':'); entries.push([key.value, this.expression()]); } while (this.match(',')); this.expect('}'); return { kind: 'object', entries, token: t }; }
    throw new NovaError('Expression attendue', t);
  }
}

function pythonizeSource(source) {
  const lines = source.split(/\r?\n/);
  const pythonStyle = lines.some(line => /^\s*(?:async\s+)?(?:def|if|elif|else|for|while)\b.*:\s*(?:#.*)?$/.test(line))
    || lines.some(line => /^\s*(?!let\b|var\b)[A-Za-z_]\w*\s*=(?!=)/.test(line))
    || lines.some(line => /^\s*[A-Za-z_]\w*\s*:\s*(?:int|float|str|bool|list|dict)\b.*=/.test(line))
    || lines.some(line => /^\s*(?:#|from\s+\w+(?:\.\w+)*\s+import\b|import\s+\w+(?:\.\w+)*(?:\s+as\s+\w+)?\s*$)/.test(line))
    || /\b(?:True|False|None|and|or|not)\b/.test(source);
  if (!pythonStyle) return { source, pythonStyle: false };
  const output = [], blocks = [];
  const stripComment = line => {
    let quote = '', escaped = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quote) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === quote) quote = '';
      } else if (c === '"' || c === "'") quote = c;
      else if (c === '#') return line.slice(0, i);
    }
    return line;
  };
  const replaceLiterals = line => {
    let result = '', quote = '', escaped = false;
    for (let i = 0; i < line.length;) {
      const c = line[i];
      if (quote) {
        result += c; i++;
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === quote) quote = '';
      } else if (c === '"' || c === "'") { quote = c; result += c; i++; }
      else if (/[A-Za-z_]/.test(c)) {
        let end = i + 1; while (/[A-Za-z0-9_]/.test(line[end] ?? '')) end++;
        const word = line.slice(i, end);
        result += ({ True: 'true', False: 'false', None: 'null' })[word] ?? word; i = end;
      } else { result += c; i++; }
    }
    return result;
  };
  for (const rawLine of lines) {
    const expanded = rawLine.replace(/\t/g, '    ');
    const uncommented = stripComment(expanded);
    if (!uncommented.trim()) { output.push(''); continue; }
    const indent = uncommented.match(/^ */)[0].length;
    let code = uncommented.trim();
    const isElseBranch = /^(?:else|elif)\b/.test(code);
    while (blocks.length && (indent <= blocks.at(-1) || (isElseBranch && indent === blocks.at(-1)))) {
      blocks.pop(); output.push('}');
    }
    let header = null, match;
    if ((match = code.match(/^async\s+def\s+(.+):$/))) header = 'async fn ' + match[1] + ' {';
    else if ((match = code.match(/^def\s+(.+):$/))) header = 'fn ' + match[1] + ' {';
    else if ((match = code.match(/^if\s+(.+):$/))) header = 'if (' + match[1] + ') {';
    else if ((match = code.match(/^elif\s+(.+):$/))) header = 'else if (' + match[1] + ') {';
    else if ((match = code.match(/^else\s*:\s*$/))) header = 'else {';
    else if ((match = code.match(/^while\s+(.+):$/))) header = 'while (' + match[1] + ') {';
    else if ((match = code.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/))) header = 'for (var ' + match[1] + ' in ' + match[2] + ') {';
    if (header) { output.push(header); blocks.push(indent); continue; }
    code = replaceLiterals(code);
    if (code === 'pass') code = ';';
    if ((match = code.match(/^assert\s+(.+)$/))) code = 'assert(' + match[1] + ')';
    if ((match = code.match(/^([A-Za-z_]\w*)\s*:\s*([A-Za-z_]\w*(?:<[^>]+>)?)\s*=\s*(.+)$/))) code = 'var ' + match[1] + ': ' + match[2] + ' = ' + match[3];
    if ((match = code.match(/^([A-Za-z_]\w*)\s*(\+=|-=|\*=|\/=|%=|\*\*=)\s*(.+)$/))) {
      const op = match[2].slice(0, -1); code = match[1] + ' = ' + match[1] + ' ' + op + ' (' + match[3] + ')';
    }
    output.push(code);
  }
  while (blocks.length) { blocks.pop(); output.push('}'); }
  return { source: output.join('\n'), pythonStyle: true };
}

function parseSource(source) {
  const normalized = pythonizeSource(source);
  const ast = new Parser(new Lexer(normalized.source).scan()).program();
  ast.pythonStyle = normalized.pythonStyle;
  return ast;
}

const BUILTIN_ARITY = {
  print: [0, Infinity], input: [0, 1], sleep: [1, 1], all: [1, 1], gather: [1, 1], race: [1, 1], len: [1, 1], str: [1, 1], number: [1, 1], int: [1, 1], float: [1, 1], bool: [1, 1], type: [1, 1], assert: [1, 2],
  range: [1, 3], push: [2, 2], pop: [1, 1], contains: [2, 2], map: [2, 2], filter: [2, 2], readText: [1, 1], writeText: [2, 2],
  typeOf: [1, 1], keys: [1, 1], sum: [1, 2], min: [1, Infinity], max: [1, Infinity], abs: [1, 1], sqrt: [1, 1], round: [1, 2], jsonEncode: [1, 1], jsonDecode: [1, 1],
  upper: [1, 1], lower: [1, 1], trim: [1, 1], split: [2, 2], join: [1, 2], replace: [3, 3], startsWith: [2, 2], endsWith: [2, 2], reverse: [1, 1], reversed: [1, 1], sort: [1, 1], sorted: [1, 1], parallelMap: [2, 2],
  enumerate: [1, 2], zip: [1, Infinity], any: [1, 1], ord: [1, 1], chr: [1, 1], pow: [2, 3], divmod: [2, 2], isinstance: [2, 2],
  repr: [1, 1], list: [0, 1], dict: [0, 1], set: [0, 1], product: [1, 2], reduce: [2, 3], flatten: [1, 2], unique: [1, 1], chunk: [2, 2], groupBy: [2, 2], find: [2, 2], count: [2, 2], values: [1, 1], entries: [1, 1], hasKey: [2, 2], merge: [1, Infinity],
  clamp: [3, 3], sign: [1, 1], gcd: [2, Infinity], lcm: [2, Infinity], factorial: [1, 1], isNaN: [1, 1], isFinite: [1, 1], log: [1, 2], log10: [1, 1], sin: [1, 1], cos: [1, 1], tan: [1, 1], degrees: [1, 1], radians: [1, 1],
  capitalize: [1, 1], title: [1, 1], isAlpha: [1, 1], isDigit: [1, 1], isAlnum: [1, 1], isSpace: [1, 1], padStart: [2, 3], padEnd: [2, 3], splitLines: [1, 1],
  readJson: [1, 1], writeJson: [2, 3], appendText: [2, 2], slice: [2, 3], repeat: [2, 2], first: [1, 1], last: [1, 1], isEmpty: [1, 1], copy: [1, 1], toJson: [1, 2], fromJson: [1, 1],
  floor: [1, 1], ceil: [1, 1], trunc: [1, 1], exp: [1, 1], log2: [1, 1], hypot: [2, Infinity], asin: [1, 1], acos: [1, 1], atan: [1, 1], atan2: [2, 2],
  isString: [1, 1], isNumber: [1, 1], isList: [1, 1], isDict: [1, 1], parseInt: [1, 2], parseFloat: [1, 1], average: [1, 1], median: [1, 1], trimStart: [1, 1], trimEnd: [1, 1], words: [1, 1]
};
Object.assign(BUILTIN_ARITY, {
  pwd: [0, 0], cd: [0, 1], up: [0, 1], back: [0, 0], home: [0, 0], ls: [0, 2], tree: [0, 2],
  makeDir: [1, 2], touch: [1, 2], exists: [1, 1], isFile: [1, 1], isDirectory: [1, 1],
  removeFile: [1, 1], removeDir: [1, 2], copyFile: [2, 2], moveFile: [2, 2], fileSize: [1, 1],
  readLines: [1, 1], writeLines: [2, 2], joinPath: [1, Infinity], resolvePath: [0, Infinity],
  basename: [1, 1], dirname: [1, 1], extension: [1, 1], relativePath: [2, 2], isAbsolute: [1, 1],
  getEnv: [1, 2], setEnv: [2, 2], platform: [0, 0], cpuCount: [0, 0], random: [0, 0], randomInt: [2, 2], randomChoice: [1, 1], shuffle: [1, 1],
  uuid: [0, 0], hash: [1, 2], timestamp: [0, 0], isoTime: [0, 0]
});

class CheckScope {
  constructor(parent = null) { this.parent = parent; this.symbols = new Map(); this.pythonStyle = parent?.pythonStyle ?? false; }
  local(name) { return this.symbols.get(name); }
  find(name) { return this.symbols.get(name) ?? this.parent?.find(name) ?? null; }
  define(name, symbol, token) {
    if (this.symbols.has(name)) throw new NovaError(`« ${name} » est déjà défini dans cette portée`, token);
    this.symbols.set(name, symbol);
  }
}

const BUILTIN_RETURN = { print: 'null', input: 'string', sleep: 'null', all: 'bool', gather: 'list<any>', race: 'any', len: 'number', str: 'string', number: 'number', int: 'number', float: 'number', bool: 'bool', type: 'string', assert: 'null', range: 'list<number>', push: 'list<any>', pop: 'any', contains: 'bool', map: 'list<any>', filter: 'list<any>', readText: 'string', writeText: 'null', typeOf: 'string', keys: 'list<string>', sum: 'number', min: 'any', max: 'any', abs: 'number', sqrt: 'number', round: 'number', jsonEncode: 'string', jsonDecode: 'any', upper: 'string', lower: 'string', trim: 'string', split: 'list<string>', join: 'string', replace: 'string', startsWith: 'bool', endsWith: 'bool', reverse: 'any', reversed: 'any', sort: 'any', sorted: 'any', parallelMap: 'list<any>', enumerate: 'list<any>', zip: 'list<any>', any: 'bool', ord: 'number', chr: 'string', pow: 'number', divmod: 'list<number>', isinstance: 'bool', repr: 'string', list: 'list<any>', dict: 'object', set: 'list<any>', product: 'number', reduce: 'any', flatten: 'list<any>', unique: 'list<any>', chunk: 'list<any>', groupBy: 'object', find: 'number', count: 'number', values: 'list<any>', entries: 'list<any>', hasKey: 'bool', merge: 'object', clamp: 'number', sign: 'number', gcd: 'number', lcm: 'number', factorial: 'number', isNaN: 'bool', isFinite: 'bool', log: 'number', log10: 'number', sin: 'number', cos: 'number', tan: 'number', degrees: 'number', radians: 'number', capitalize: 'string', title: 'string', isAlpha: 'bool', isDigit: 'bool', isAlnum: 'bool', isSpace: 'bool', padStart: 'string', padEnd: 'string', splitLines: 'list<string>', readJson: 'any', writeJson: 'null', appendText: 'null', slice: 'any', repeat: 'any', first: 'any', last: 'any', isEmpty: 'bool', copy: 'any', toJson: 'string', fromJson: 'any', floor: 'number', ceil: 'number', trunc: 'number', exp: 'number', log2: 'number', hypot: 'number', asin: 'number', acos: 'number', atan: 'number', atan2: 'number', isString: 'bool', isNumber: 'bool', isList: 'bool', isDict: 'bool', parseInt: 'number', parseFloat: 'number', average: 'number', median: 'number', trimStart: 'string', trimEnd: 'string', words: 'list<string>' };
Object.assign(BUILTIN_RETURN, {
  pwd: 'string', cd: 'string', up: 'string', back: 'string', home: 'string', ls: 'list<any>', tree: 'string', makeDir: 'null', touch: 'null',
  exists: 'bool', isFile: 'bool', isDirectory: 'bool', removeFile: 'null', removeDir: 'null', copyFile: 'null', moveFile: 'null',
  fileSize: 'number', readLines: 'list<string>', writeLines: 'null', joinPath: 'string', resolvePath: 'string', basename: 'string',
  dirname: 'string', extension: 'string', relativePath: 'string', isAbsolute: 'bool', getEnv: 'any', setEnv: 'null', platform: 'string', cpuCount: 'number',
  random: 'number', randomInt: 'number', randomChoice: 'any', shuffle: 'list<any>', uuid: 'string', hash: 'string', timestamp: 'number', isoTime: 'string'
});

function callableInfo(node, scope) {
  if (node?.kind === 'lambda') return { min: node.params.filter(p => !p.defaultValue).length, max: node.params.length, paramTypes: node.params.map(p => p.type), returnType: node.returnType ?? 'any' };
  if (node?.kind === 'variable') return scope.find(node.name)?.callable ?? null;
  return null;
}
function compatible(actual, expected) {
  if (!expected || expected === 'any' || actual === 'any' || actual === undefined || actual === expected) return true;
  if (expected.startsWith('list<') && actual.startsWith('list<')) return compatible(actual.slice(5, -1), expected.slice(5, -1));
  return false;
}
function requireType(actual, expected, token, where) {
  if (!compatible(actual, expected)) throw new NovaError(`${where} : type ${expected} attendu, type ${actual} reçu`, token);
}
function checkExpression(node, scope) {
  switch (node.kind) {
    case 'literal': return node.value === null ? 'null' : typeof node.value === 'number' ? 'number' : typeof node.value === 'boolean' ? 'bool' : 'string';
    case 'template': for (const part of node.parts) if (part.kind === 'expression') checkExpression(part.expression, scope); return 'string';
    case 'variable': { const symbol = scope.find(node.name); if (!symbol) throw new NovaError(`Nom inconnu « ${node.name} »`, node.token); return symbol.type ?? 'any'; }
    case 'array': { const types = node.items.map(item => checkExpression(item, scope)); const itemType = types.length === 0 ? 'any' : types.every(t => compatible(t, types[0]) && compatible(types[0], t)) ? types[0] : 'any'; return `list<${itemType}>`; }
    case 'comprehension': {
      const iterableType = checkExpression(node.iterable, scope);
      const itemType = iterableType.startsWith('list<') ? iterableType.slice(5, -1) : iterableType === 'string' || iterableType === 'object' ? 'string' : 'any';
      const local = new CheckScope(scope); local.define(node.name, { mutable: false, type: itemType }, node.token);
      if (node.filter) { const filterType = checkExpression(node.filter, local); if (!scope.pythonStyle) requireType(filterType, 'bool', node.filter.token, 'Filtre de compréhension'); }
      const valueType = checkExpression(node.value, local); return `list<${valueType}>`;
    }
    case 'object': for (const [, value] of node.entries) checkExpression(value, scope); return 'object';
    case 'property': { const obj = checkExpression(node.object, scope); return node.key === 'length' && (obj === 'string' || obj.startsWith('list<')) ? 'number' : 'any'; }
    case 'index': { const obj = checkExpression(node.object, scope); checkExpression(node.index, scope); return obj.startsWith('list<') ? obj.slice(5, -1) : obj === 'string' ? 'string' : 'any'; }
    case 'assign': {
      const actual = checkExpression(node.value, scope), target = node.target;
      if (target.kind === 'variable') {
        const symbol = scope.find(target.name);
        if (!symbol && scope.pythonStyle) { scope.define(target.name, { mutable: true, type: 'any', typed: false }, target.token); return actual; }
        if (!symbol) throw new NovaError(`Nom inconnu « ${target.name} »`, target.token);
        if (!symbol.mutable) throw new NovaError(`« ${target.name} » est immuable ; déclare-le avec var pour le modifier`, node.token);
        if (scope.pythonStyle && !symbol.typed) symbol.type = 'any';
        if (symbol.type) requireType(actual, symbol.type, node.token, `Affectation de « ${target.name} »`); else symbol.type = actual;
      } else if (target.kind === 'property') checkExpression(target.object, scope);
      else { checkExpression(target.object, scope); checkExpression(target.index, scope); }
      return actual;
    }
    case 'unary': { const type = checkExpression(node.value, scope); if (node.op === '-') requireType(type, 'number', node.token, 'Opérateur « - »'); return node.op === '!' ? 'bool' : 'number'; }
    case 'await': checkExpression(node.value, scope); return 'any';
    case 'binary': {
      const left = checkExpression(node.left, scope), right = checkExpression(node.right, scope);
      if (node.op === '**') { requireType(left, 'number', node.left.token, 'Opérateur exponentiel'); requireType(right, 'number', node.right.token, 'Opérateur exponentiel'); return 'number'; }
      if (node.op === '+' && (left === 'string' || right === 'string')) return 'string';
      if (['in', 'not in'].includes(node.op)) return 'bool';
      if (['and', 'or'].includes(node.op) && scope.pythonStyle) return left === right ? left : 'any';
      if (['+', '-', '*', '/', '%'].includes(node.op)) { requireType(left, 'number', node.left.token, `Opérateur « ${node.op} »`); requireType(right, 'number', node.right.token, `Opérateur « ${node.op} »`); return 'number'; }
      if (['&&', '||'].includes(node.op)) { requireType(left, 'bool', node.left.token, `Opérateur « ${node.op} »`); requireType(right, 'bool', node.right.token, `Opérateur « ${node.op} »`); }
      return 'bool';
    }
    case 'call': {
      checkExpression(node.callee, scope);
      const signature = callableInfo(node.callee, scope);
      if (signature && (node.args.length < signature.min || node.args.length > signature.max)) {
        const expected = signature.min === signature.max ? `${signature.min}` : `${signature.min} à ${signature.max === Infinity ? 'plus' : signature.max}`;
        throw new NovaError(`Cet appel attend ${expected} argument(s), reçu ${node.args.length}`, node.token);
      }
      const argTypes = node.args.map(arg => checkExpression(arg, scope));
      if (signature?.paramTypes) signature.paramTypes.forEach((type, i) => { if (type && i < argTypes.length) requireType(argTypes[i], type, node.args[i].token, 'Argument ' + (i + 1)); });
      const name = node.callee.kind === 'variable' ? node.callee.name : null;
      return signature?.returnType ?? BUILTIN_RETURN[name] ?? 'any';
    }
    case 'lambda': {
      const local = new CheckScope(scope);
      for (const param of node.params) {
        local.define(param.name, { mutable: local.pythonStyle, type: param.type ?? 'any', typed: Boolean(param.type) }, param.token);
        if (param.defaultValue) { const actual = checkExpression(param.defaultValue, local); if (param.type) requireType(actual, param.type, param.token, 'Valeur par défaut'); }
      }
      checkStatements(node.body, local, { functionDepth: 1, loopDepth: 0, returnType: node.returnType });
      return 'function';
    }
    default: throw new NovaError(`Vérification impossible pour ${node.kind}`, node.token);
  }
}

function checkStatements(statements, scope, context = { functionDepth: 0, loopDepth: 0 }, isRoot = false) {
  for (const statement of statements) {
    switch (statement.kind) {
      case 'empty': break;
      case 'import': break;
      case 'declare':
        { const inferred = checkExpression(statement.value, scope); if (statement.type) requireType(inferred, statement.type, statement.token, `Déclaration de « ${statement.name} »`); const symbol = isRoot ? scope.local(statement.name) : null; if (symbol) symbol.type = statement.type ?? inferred; if (!isRoot) scope.define(statement.name, { mutable: statement.mutable, type: statement.type ?? inferred, typed: Boolean(statement.type), callable: callableInfo(statement.value, scope) }, statement.token); }
        break;
      case 'expression': checkExpression(statement.expr, scope); break;
      case 'return':
        if (context.functionDepth === 0) throw new NovaError('return doit être utilisé dans une fonction', statement.token);
        if (context.returnType) requireType(statement.value ? checkExpression(statement.value, scope) : 'void', context.returnType, statement.token, 'Valeur retournée');
        else if (statement.value) checkExpression(statement.value, scope);
        break;
      case 'break': case 'continue':
        if (context.loopDepth === 0) throw new NovaError(`${statement.kind} doit être utilisé dans une boucle`, statement.token);
        break;
      case 'block': checkStatements(statement.body, scope.pythonStyle ? scope : new CheckScope(scope), context); break;
      case 'if':
        if (!scope.pythonStyle) requireType(checkExpression(statement.test, scope), 'bool', statement.test.token, 'Condition if');
        else checkExpression(statement.test, scope);
        checkStatements(statement.yes, scope.pythonStyle ? scope : new CheckScope(scope), context);
        checkStatements(statement.no, scope.pythonStyle ? scope : new CheckScope(scope), context);
        break;
      case 'while':
        if (!scope.pythonStyle) requireType(checkExpression(statement.test, scope), 'bool', statement.test.token, 'Condition while');
        else checkExpression(statement.test, scope);
        checkStatements(statement.body, scope.pythonStyle ? scope : new CheckScope(scope), { ...context, loopDepth: context.loopDepth + 1 });
        break;
      case 'for': {
        checkExpression(statement.iterable, scope);
        const iterableType = checkExpression(statement.iterable, scope); const itemType = iterableType.startsWith('list<') ? iterableType.slice(5, -1) : iterableType === 'string' || iterableType === 'object' ? 'string' : 'any';
        const local = scope.pythonStyle ? scope : new CheckScope(scope);
        if (scope.pythonStyle) scope.symbols.set(statement.name, { mutable: true, type: itemType, typed: false });
        else local.define(statement.name, { mutable: statement.mutable, type: itemType }, statement.token);
        checkStatements(statement.body, local, { ...context, loopDepth: context.loopDepth + 1 });
        break;
      }
      case 'function': {
        const signature = { min: statement.params.filter(p => !p.defaultValue).length, max: statement.params.length, paramTypes: statement.params.map(p => p.type), returnType: statement.returnType ?? 'any' };
        if (!isRoot) scope.define(statement.name, { mutable: false, type: 'function', callable: signature }, statement.token);
        const local = new CheckScope(scope);
        for (const param of statement.params) {
          local.define(param.name, { mutable: local.pythonStyle, type: param.type ?? 'any', typed: Boolean(param.type) }, param.token);
          if (param.defaultValue) { const actual = checkExpression(param.defaultValue, local); if (param.type) requireType(actual, param.type, param.token, 'Valeur par défaut'); }
        }
        if (statement.returnType && statement.returnType !== 'void' && !containsReturn(statement.body)) throw new NovaError(`La fonction « ${statement.name} » annonce ${statement.returnType} mais ne retourne aucune valeur`, statement.token);
        checkStatements(statement.body, local, { functionDepth: context.functionDepth + 1, loopDepth: 0, returnType: statement.returnType });
        break;
      }
      default: throw new NovaError(`Vérification impossible pour ${statement.kind}`, statement.token);
    }
  }
}

function containsReturn(statements) {
  return statements.some(s => s.kind === 'return' || s.kind === 'block' && containsReturn(s.body) || s.kind === 'if' && (containsReturn(s.yes) || containsReturn(s.no)) || (s.kind === 'while' || s.kind === 'for') && containsReturn(s.body));
}

function checkProgram(ast, imported = new Map(), existingScope = null) {
  const root = existingScope ?? new CheckScope();
  if (!existingScope) root.pythonStyle = ast.pythonStyle ?? false;
  if (!existingScope) { for (const [name, [min, max]] of Object.entries(BUILTIN_ARITY)) root.define(name, { mutable: false, callable: { min, max } }); root.define('args', { mutable: false, type: 'list<string>' }); }
  for (const statement of ast) if (statement.kind === 'import') {
    if (statement.namespace) root.symbols.set(statement.alias, { mutable: false, type: 'object' });
    else for (const entry of statement.names ?? []) { const name = typeof entry === 'string' ? entry : entry.alias; root.symbols.set(name, { mutable: false, ...(imported.get(name) ?? { type: 'any' }) }); }
  }
  for (const statement of ast) {
    if (statement.kind === 'function') root.define(statement.name, { mutable: false, type: 'function', callable: { min: statement.params.filter(p => !p.defaultValue).length, max: statement.params.length, paramTypes: statement.params.map(p => p.type), returnType: statement.returnType ?? 'any' } }, statement.token);
    else if (statement.kind === 'declare') root.define(statement.name, { mutable: statement.mutable, type: statement.type, typed: Boolean(statement.type), callable: callableInfo(statement.value, root) }, statement.token);
  }
  checkStatements(ast, root, { functionDepth: 0, loopDepth: 0 }, true);
  return root;
}

class Environment {
  constructor(parent = null, pythonStyle = parent?.pythonStyle ?? false) { this.parent = parent; this.values = new Map(); this.pythonStyle = pythonStyle; }
  define(name, value, mutable) { if (this.values.has(name)) throw new NovaError(`« ${name} » est déjà défini`); this.values.set(name, { value, mutable }); }
  bindImport(name, value) { this.values.set(name, { value, mutable: false }); }
  find(name) { if (this.values.has(name)) return this.values.get(name); if (this.parent) return this.parent.find(name); throw new NovaError(`Nom inconnu « ${name} »`); }
  get(name) { return this.find(name).value; }
  set(name, value) {
    let env = this;
    while (env) {
      if (env.values.has(name)) { const entry = env.values.get(name); if (!entry.mutable) throw new NovaError('« ' + name + ' » est immuable (utilise var pour le modifier)'); entry.value = value; return value; }
      env = env.parent;
    }
    if (this.pythonStyle) { this.define(name, value, true); return value; }
    throw new NovaError('Nom inconnu « ' + name + ' »');
  }
  captureValues(target = {}) { if (this.parent) this.parent.captureValues(target); for (const [name, entry] of this.values) if (typeof entry.value !== 'function') target[name] = entry.value; return target; }
}
const returned = value => ({ __novaReturn: true, value });
const broken = { __novaBreak: true };
const continued = { __novaContinue: true };

async function bindParameters(params, args, closure, label, token) {
  const required = params.filter(param => !param.defaultValue).length;
  if (args.length < required || args.length > params.length) {
    throw new NovaError(label + ' attend ' + required + ' à ' + params.length + ' argument(s), reçu ' + args.length, token);
  }
  const local = new Environment(closure);
  for (let i = 0; i < params.length; i++) {
    const param = params[i];
    const value = i < args.length ? args[i] : await evaluate(param.defaultValue, local);
    local.define(param.name, value, local.pythonStyle);
  }
  return local;
}

function sortValues(values) {
  const copy = [...values];
  if (copy.every(value => typeof value === 'number')) return copy.sort((a, b) => a - b);
  if (copy.every(value => typeof value === 'string')) return copy.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  if (copy.length === 0) return copy;
  throw new NovaError('sort attend une liste homogène de nombres ou de chaînes');
}

function padString(value, width, fill = ' ', align = 'right') {
  width = Number(width); const chars = Array.from(String(fill));
  if (!Number.isInteger(width) || width < 0 || width > 1_000_000 || !chars.length) throw new NovaError('Le remplissage attend une largeur entre 0 et un million et un texte non vide');
  const missing = Math.max(0, width - Array.from(value).length);
  const make = count => Array.from({ length: count }, (_, i) => chars[i % chars.length]).join('');
  const left = align === 'left' ? missing : align === 'center' ? Math.floor(missing / 2) : 0;
  return make(left) + value + make(missing - left);
}

function flattenValues(value, depth = Infinity, result = []) {
  for (const item of value) {
    if (Array.isArray(item) && depth > 0) flattenValues(item, depth - 1, result);
    else result.push(item);
  }
  return result;
}

function uniqueValues(values) { const seen = new Set(); return values.filter(value => { if (seen.has(value)) return false; seen.add(value); return true; }); }

function integerGcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }

function getNovaProperty(object, key, token) {
  if ((Array.isArray(object) || typeof object === 'string') && key === 'length') return object.length;
  if (Array.isArray(object)) {
    const methods = {
      append: value => { object.push(value); return null; },
      extend: values => { if (!Array.isArray(values)) throw new NovaError('extend attend une liste'); object.push(...values); return null; },
      pop: (index = -1) => { if (!object.length) return null; const i = index < 0 ? object.length + index : index; if (!Number.isInteger(i) || i < 0 || i >= object.length) throw new NovaError('Indice pop invalide'); return object.splice(i, 1)[0]; },
      insert: (index, value) => { const i = index < 0 ? Math.max(0, object.length + index) : Math.min(object.length, index); object.splice(i, 0, value); return null; },
      copy: () => [...object],
      count: value => object.filter(item => item === value).length,
      index: value => { const i = object.indexOf(value); if (i < 0) throw new NovaError('Valeur absente de la liste'); return i; },
      reverse: () => { object.reverse(); return null; },
      clear: () => { object.length = 0; return null; },
      remove: value => { const i = object.indexOf(value); if (i < 0) throw new NovaError('Valeur absente de la liste'); object.splice(i, 1); return null; },
      includes: value => object.includes(value),
      sort: () => { const sorted = sortValues(object); object.splice(0, object.length, ...sorted); return null; }
    };
    if (Object.hasOwn(methods, key)) return methods[key];
  }
  if (typeof object === 'string') {
    const methods = {
      upper: () => object.toUpperCase(), lower: () => object.toLowerCase(), strip: () => object.trim(), trim: () => object.trim(),
      startswith: value => object.startsWith(String(value)), endswith: value => object.endsWith(String(value)),
      replace: (search, replacement) => object.replaceAll(String(search), String(replacement)),
      split: (separator = null) => separator == null ? object.trim().split(/\s+/).filter(Boolean) : object.split(String(separator)),
      splitlines: () => object.split(/\r?\n/),
      find: value => object.indexOf(String(value)), count: value => String(value) === '' ? Array.from(object).length + 1 : object.split(String(value)).length - 1,
      capitalize: () => { const chars = Array.from(object); return chars.length ? chars[0].toLocaleUpperCase() + chars.slice(1).join('') : ''; },
      title: () => object.replace(/(^|\s)(\p{L})/gu, (_, gap, letter) => gap + letter.toLocaleUpperCase()),
      isalpha: () => object.length > 0 && /^\p{L}+$/u.test(object), isdigit: () => object.length > 0 && /^\p{N}+$/u.test(object),
      isalnum: () => object.length > 0 && /^[\p{L}\p{N}]+$/u.test(object), isspace: () => object.length > 0 && /^\s+$/u.test(object),
      center: (width, fill = ' ') => padString(object, width, fill, 'center'), ljust: (width, fill = ' ') => padString(object, width, fill, 'right'), rjust: (width, fill = ' ') => padString(object, width, fill, 'left'),
      join: values => { if (!Array.isArray(values)) throw new NovaError('join attend une liste'); return values.map(format).join(object); }
    };
    if (Object.hasOwn(methods, key)) return methods[key];
  }
  if (object && typeof object === 'object') {
    const methods = {
      keys: () => Object.keys(object), values: () => Object.values(object), items: () => Object.entries(object).map(([k, v]) => [k, v]),
      get: (name, fallback = null) => Object.hasOwn(object, name) ? object[name] : fallback,
      has: name => Object.hasOwn(object, name),
      set: (name, value) => { object[name] = value; return value; },
      delete: name => { const existed = Object.hasOwn(object, name); delete object[name]; return existed; },
      clear: () => { for (const name of Object.keys(object)) delete object[name]; return null; },
      update: other => { if (other == null || typeof other !== 'object') throw new NovaError('update attend un objet'); Object.assign(object, other); return null; },
      copy: () => Object.assign(Object.create(null), object)
    };
    if (Object.hasOwn(methods, key)) return methods[key];
    if (Object.hasOwn(object, key)) return object[key];
  }
  throw new NovaError('Propriété inconnue « ' + key + ' »', token);
}

function addLocation(error, token) {
  if (!token || error.token) return error;
  const wrapped = error instanceof NovaError ? error : new NovaError(error?.message ?? String(error));
  wrapped.token = token;
  wrapped.message += ` at ${token.line}:${token.column}`;
  return wrapped;
}

async function evaluate(node, env) {
  try { return await evaluateNode(node, env); }
  catch (error) { throw addLocation(error, node.token); }
}

async function evaluateNode(node, env) {
  switch (node.kind) {
    case 'literal': return node.value;
    case 'template': { let result = ''; for (const part of node.parts) result += part.kind === 'text' ? part.value : format(await evaluate(part.expression, env)); return result; }
    case 'array': return Promise.all(node.items.map(x => evaluate(x, env)));
    case 'comprehension': {
      const source = await evaluate(node.iterable, env);
      if (source == null || !(Array.isArray(source) || typeof source === 'string' || typeof source === 'object')) throw new NovaError('Une compréhension attend une liste, une chaîne ou un objet', node.token);
      const values = Array.isArray(source) || typeof source === 'string' ? source : Object.keys(source);
      const result = [];
      for (const item of values) {
        const local = new Environment(env); local.define(node.name, item, false);
        if (node.filter && !novaTruthy(await evaluate(node.filter, local))) continue;
        result.push(await evaluate(node.value, local));
      }
      return result;
    }
    case 'object': { const pairs = await Promise.all(node.entries.map(async ([k, v]) => [k, await evaluate(v, env)])); return Object.assign(Object.create(null), Object.fromEntries(pairs)); }
    case 'variable': return env.get(node.name);
    case 'lambda': {
      const closure = env;
      const fn = async (...args) => {
        const local = await bindParameters(node.params, args, closure, 'La fonction anonyme', node.token);
        const result = await execute(node.body, local); return result?.__novaReturn ? result.value : null;
      };
      fn.__novaLambda = { node, closure };
      return fn;
    }
    case 'property': { const obj = await evaluate(node.object, env); if (obj == null) throw new NovaError('Impossible de lire une propriété sur null', node.token); return getNovaProperty(obj, node.key, node.token); }
    case 'index': {
      const obj = await evaluate(node.object, env), i = await evaluate(node.index, env);
      if (obj == null || !(Array.isArray(obj) || typeof obj === 'string' || typeof obj === 'object')) throw new NovaError('Valeur non indexable', node.token);
      if (Array.isArray(obj) || typeof obj === 'string') {
        const index = i < 0 ? obj.length + i : i;
        if (!Number.isInteger(index) || index < 0 || index >= obj.length) throw new NovaError('Indice invalide : ' + i, node.token);
        return obj[index];
      }
      if (typeof obj === 'object' && !Object.hasOwn(obj, i)) throw new NovaError(`Clé inconnue « ${i} »`, node.token);
      return obj[i];
    }
    case 'assign': { const value = await evaluate(node.value, env), target = node.target; if (target.kind === 'variable') return env.set(target.name, value); const object = await evaluate(target.object, env); const key = target.kind === 'property' ? target.key : await evaluate(target.index, env); if (object == null) throw new NovaError('Impossible de modifier une valeur null', node.token); if (Array.isArray(object) && (!Number.isInteger(key) || key < 0 || key >= object.length)) throw new NovaError(`Indice de liste invalide : ${key}`, node.token); if (typeof object === 'string') throw new NovaError('Une chaîne ne peut pas être modifiée caractère par caractère', node.token); object[key] = value; return value; }
    case 'unary': { const v = await evaluate(node.value, env); if (node.op === '!') return !novaTruthy(v); if (typeof v !== 'number') throw new NovaError('« - » attend un nombre', node.token); return -v; }
    case 'await': return await evaluate(node.value, env);
    case 'binary': {
      const a = await evaluate(node.left, env);
      if (node.op === 'and') return novaTruthy(a) ? await evaluate(node.right, env) : a;
      if (node.op === 'or') return novaTruthy(a) ? a : await evaluate(node.right, env);
      if (node.op === '&&') return a && await evaluate(node.right, env);
      if (node.op === '||') return a || await evaluate(node.right, env);
      const b = await evaluate(node.right, env);
      switch (node.op) {
        case '**': if (typeof a !== 'number' || typeof b !== 'number') throw new NovaError('L’exponentiation attend deux nombres', node.token); return a ** b;
        case 'in': case 'not in': {
          const found = Array.isArray(b) ? b.includes(a) : typeof b === 'string' ? b.includes(String(a)) : b != null && typeof b === 'object' ? Object.hasOwn(b, a) : false;
          return node.op === 'in' ? found : !found;
        }
        case '+': if (typeof a === 'string' || typeof b === 'string') return String(a) + String(b); if (typeof a !== 'number' || typeof b !== 'number') throw new NovaError('« + » attend deux nombres ou au moins une chaîne', node.token); return a + b;
        case '-': case '*': case '/': case '%': if (typeof a !== 'number' || typeof b !== 'number') throw new NovaError(`« ${node.op} » attend deux nombres`, node.token); if (node.op === '/' && b === 0) throw new NovaError('Division par zéro', node.token); if (node.op === '-') return a - b; if (node.op === '*') return a * b; if (node.op === '/') return a / b; return a % b;
        case '==': return a === b; case '!=': return a !== b;
        case '<': case '<=': case '>': case '>=': if (typeof a !== typeof b || !['number', 'string'].includes(typeof a)) throw new NovaError(`« ${node.op} » compare deux nombres ou deux chaînes`, node.token); if (node.op === '<') return a < b; if (node.op === '<=') return a <= b; if (node.op === '>') return a > b; return a >= b;
      }
      break;
    }
    case 'call': {
      const fn = await evaluate(node.callee, env); if (typeof fn !== 'function') throw new NovaError('Cette valeur ne peut pas être appelée', node.token);
      const args = await Promise.all(node.args.map(x => evaluate(x, env))); return await fn(...args);
    }
    default: throw new NovaError(`Expression non prise en charge : ${node.kind}`, node.token);
  }
}

async function execute(statements, env) {
  for (const s of statements) {
    try { switch (s.kind) {
      case 'empty': break;
      case 'import': break;
      case 'declare': env.define(s.name, await evaluate(s.value, env), s.mutable); break;
      case 'expression': { const r = await evaluate(s.expr, env); if (r?.__novaReturn || r?.__novaBreak || r?.__novaContinue) return r; break; }
      case 'return': return returned(s.value ? await evaluate(s.value, env) : null);
      case 'break': return broken;
      case 'continue': return continued;
      case 'block': { const r = await execute(s.body, env.pythonStyle ? env : new Environment(env)); if (r) return r; break; }
      case 'if': { const yes = await evaluate(s.test, env); const r = await execute((env.pythonStyle ? novaTruthy(yes) : yes) ? s.yes : s.no, env.pythonStyle ? env : new Environment(env)); if (r) return r; break; }
      case 'while': {
        let n = 0;
        while (env.pythonStyle ? novaTruthy(await evaluate(s.test, env)) : await evaluate(s.test, env)) {
          if (++n > 1_000_000) throw new NovaError('Boucle interrompue après un million de tours', s.token);
          const r = await execute(s.body, env.pythonStyle ? env : new Environment(env));
          if (r?.__novaReturn) return r;
          if (r?.__novaBreak) break;
        }
        break;
      }
      case 'for': {
        const value = await evaluate(s.iterable, env);
        if (value == null || !(Array.isArray(value) || typeof value === 'string' || typeof value === 'object')) throw new NovaError('La valeur après « in » doit être une liste, une chaîne ou un objet', s.token);
        const items = Array.isArray(value) || typeof value === 'string' ? value : Object.keys(value);
        let n = 0;
        for (const item of items) {
          if (++n > 1_000_000) throw new NovaError('Boucle interrompue après un million de tours', s.token);
          const local = env.pythonStyle ? env : new Environment(env);
          if (env.pythonStyle) local.set(s.name, item); else local.define(s.name, item, s.mutable);
          const r = await execute(s.body, local);
          if (r?.__novaReturn) return r;
          if (r?.__novaBreak) break;
        }
        break;
      }
      case 'function': {
        const closure = env;
        const fn = async (...args) => { const local = await bindParameters(s.params, args, closure, s.name, s.token); const r = await execute(s.body, local); return r?.__novaReturn ? r.value : null; };
        env.define(s.name, fn, false); break;
      }
      default: throw new NovaError(`Instruction non prise en charge : ${s.kind}`, s.token);
    } } catch (error) { throw addLocation(error, s.token); }
  }
  return null;
}

const STANDARD_MODULE_EXPORTS = {
  math: ['pi', 'e', 'tau', 'inf', 'nan', 'sqrt', 'pow', 'floor', 'ceil', 'trunc', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'log', 'log2', 'log10', 'exp', 'hypot', 'abs', 'round', 'isNaN', 'isFinite', 'factorial', 'gcd', 'lcm', 'degrees', 'radians'],
  json: ['dumps', 'loads', 'encode', 'decode', 'parse', 'stringify'],
  random: ['random', 'randint', 'choice', 'shuffle', 'seed'],
  time: ['sleep', 'time', 'now', 'iso', 'measure'],
  path: ['join', 'resolve', 'basename', 'dirname', 'extname', 'normalize', 'relative', 'isAbsolute', 'parse', 'separator'],
  os: ['platform', 'cpuCount', 'cwd', 'home', 'tmpDir', 'separator', 'eol', 'getEnv', 'setEnv', 'listDir', 'exists', 'mkdir'],
  sys: ['argv', 'platform', 'version', 'pid', 'cwd', 'env'],
  fs: ['readText', 'writeText', 'appendText', 'readJson', 'writeJson', 'exists', 'listDir', 'mkdir', 'remove', 'copy', 'move', 'stat', 'isFile', 'isDirectory', 'size'],
  re: ['test', 'search', 'match', 'findAll', 'replace', 'split', 'escape'],
  statistics: ['mean', 'average', 'median', 'mode', 'variance', 'stdev', 'populationVariance', 'populationStdev'],
  url: ['parse', 'resolve', 'encode', 'decode', 'encodeComponent', 'decodeComponent'],
  crypto: ['uuid', 'hash', 'randomBytes', 'secureRandom'],
  string: ['asciiLowercase', 'asciiUppercase', 'digits', 'whitespace'],
  collections: ['unique', 'flatten', 'chunk', 'frequencies', 'union', 'intersection', 'difference'],
  console: ['log', 'warn', 'error', 'clear'],
  checks: ['ok', 'equal', 'notEqual', 'throws']
};

function createStandardModule(name, cliArgs = []) {
  if (name === 'math') return Object.freeze({
    pi: Math.PI, e: Math.E, tau: Math.PI * 2, inf: Infinity, nan: NaN,
    sqrt: Math.sqrt, pow: Math.pow, floor: Math.floor, ceil: Math.ceil, trunc: Math.trunc, round: Math.round,
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
    log: Math.log, log2: Math.log2, log10: Math.log10, exp: Math.exp, hypot: Math.hypot, abs: Math.abs,
    isNaN: Number.isNaN, isFinite: Number.isFinite,
    factorial: value => { if (!Number.isInteger(value) || value < 0 || value > 170) throw new NovaError('factorial attend un entier entre 0 et 170'); let result = 1; for (let i = 2; i <= value; i++) result *= i; return result; },
    gcd: (...values) => { if (values.length < 2 || !values.every(Number.isSafeInteger)) throw new NovaError('gcd attend au moins deux entiers'); return values.reduce(integerGcd); },
    lcm: (...values) => { if (values.length < 2 || !values.every(Number.isSafeInteger)) throw new NovaError('lcm attend au moins deux entiers'); return values.reduce((a, b) => a === 0 || b === 0 ? 0 : Math.abs((a / integerGcd(a, b)) * b)); },
    degrees: value => value * 180 / Math.PI, radians: value => value * Math.PI / 180
  });
  if (name === 'json') {
    const decode = value => { try { return JSON.parse(String(value)); } catch { throw new NovaError('JSON invalide'); } };
    const encode = (value, indent = 0) => JSON.stringify(value, null, indent);
    return Object.freeze({ dumps: encode, loads: decode, encode, decode, parse: decode, stringify: encode });
  }
  if (name === 'random') {
    let state = (Date.now() >>> 0) || 1;
    const random = () => { state = (1664525 * state + 1013904223) >>> 0; return state / 0x100000000; };
    return Object.freeze({
      random,
      randint: (low, high) => { if (!Number.isInteger(low) || !Number.isInteger(high) || low > high) throw new NovaError('randint attend deux entiers dans l’ordre croissant'); return low + Math.floor(random() * (high - low + 1)); },
      choice: values => { if (!Array.isArray(values) || !values.length) throw new NovaError('choice attend une liste non vide'); return values[Math.floor(random() * values.length)]; },
      shuffle: values => { if (!Array.isArray(values)) throw new NovaError('shuffle attend une liste'); const copy = [...values]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; },
      seed: value => { state = Number(value) >>> 0; return null; }
    });
  }
  if (name === 'time') return Object.freeze({
    sleep: ms => new Promise(resolve => setTimeout(resolve, Math.max(0, Number(ms)))),
    time: () => Date.now() / 1000, now: () => Date.now(), iso: () => new Date().toISOString(),
    measure: async callback => { if (typeof callback !== 'function') throw new NovaError('measure attend une fonction'); const start = Date.now(); const value = await callback(); return { value, milliseconds: Date.now() - start }; }
  });
  if (name === 'path') return Object.freeze({
    join: (...parts) => path.join(...parts.map(String)), resolve: (...parts) => path.resolve(...parts.map(String)),
    basename: value => path.basename(String(value)), dirname: value => path.dirname(String(value)), extname: value => path.extname(String(value)),
    normalize: value => path.normalize(String(value)), relative: (from, to) => path.relative(String(from), String(to)),
    isAbsolute: value => path.isAbsolute(String(value)), separator: path.sep,
    parse: value => { const result = path.parse(String(value)); return { root: result.root, dir: result.dir, base: result.base, ext: result.ext, name: result.name }; }
  });
  if (name === 'os') return Object.freeze({
    platform: process.platform, cpuCount: os.availableParallelism?.() ?? os.cpus().length, cwd: () => process.cwd(),
    home: os.homedir(), tmpDir: os.tmpdir(), separator: path.sep, eol: os.EOL,
    getEnv: (name, fallback = null) => process.env[String(name)] ?? fallback,
    setEnv: (name, value) => { process.env[String(name)] = String(value); return null; },
    listDir: async directory => fs.readdir(String(directory)), exists: async filename => { try { await fs.access(String(filename)); return true; } catch { return false; } },
    mkdir: async directory => { await fs.mkdir(String(directory), { recursive: true }); return null; }
  });
  if (name === 'sys') return Object.freeze({
    argv: [...cliArgs], platform: process.platform, version: VERSION, pid: process.pid, cwd: process.cwd(), env: { ...process.env }
  });
  if (name === 'fs') return Object.freeze({
    readText: async filename => fs.readFile(path.resolve(String(filename)), 'utf8'),
    writeText: async (filename, value) => { await fs.writeFile(path.resolve(String(filename)), String(value), 'utf8'); return null; },
    appendText: async (filename, value) => { await fs.appendFile(path.resolve(String(filename)), String(value), 'utf8'); return null; },
    readJson: async filename => { try { return JSON.parse(await fs.readFile(path.resolve(String(filename)), 'utf8')); } catch (error) { throw new NovaError(`Lecture JSON impossible : ${error.message}`); } },
    writeJson: async (filename, value, indent = 2) => { await fs.writeFile(path.resolve(String(filename)), JSON.stringify(value, null, indent) + '\n', 'utf8'); return null; },
    exists: async filename => { try { await fs.access(path.resolve(String(filename))); return true; } catch { return false; } },
    listDir: async directory => fs.readdir(path.resolve(String(directory))),
    mkdir: async directory => { await fs.mkdir(path.resolve(String(directory)), { recursive: true }); return null; },
    remove: async (filename, recursive = false) => { await fs.rm(path.resolve(String(filename)), { recursive: Boolean(recursive) }); return null; },
    copy: async (source, destination) => { await fs.cp(path.resolve(String(source)), path.resolve(String(destination)), { recursive: true }); return null; },
    move: async (source, destination) => { await fs.rename(path.resolve(String(source)), path.resolve(String(destination))); return null; },
    stat: async filename => { const s = await fs.stat(path.resolve(String(filename))); return { size: s.size, isFile: s.isFile(), isDirectory: s.isDirectory(), modified: s.mtime.toISOString() }; },
    isFile: async filename => { try { return (await fs.stat(path.resolve(String(filename))).then(s => s.isFile())); } catch { return false; } },
    isDirectory: async filename => { try { return (await fs.stat(path.resolve(String(filename))).then(s => s.isDirectory())); } catch { return false; } },
    size: async filename => (await fs.stat(path.resolve(String(filename))).then(s => s.size))
  });
  if (name === 're') {
    const make = (pattern, flags = '') => { try { return new RegExp(String(pattern), String(flags).replace(/[gy]/g, '')); } catch (error) { throw new NovaError(`Expression reguliere invalide : ${error.message}`); } };
    const describe = (match, input) => match ? { match: match[0], groups: match.slice(1), index: match.index, input } : null;
    return Object.freeze({
      test: (pattern, input, flags = '') => make(pattern, flags).test(String(input)),
      search: (pattern, input, flags = '') => describe(make(pattern, flags).exec(String(input)), String(input)),
      match: (pattern, input, flags = '') => { const result = make(pattern, flags).exec(String(input)); return result && result.index === 0 ? describe(result, String(input)) : null; },
      findAll: (pattern, input, flags = '') => { const source = String(input); try { const regex = new RegExp(String(pattern), String(flags).replace(/[gy]/g, '') + 'g'); return Array.from(source.matchAll(regex), item => [item[0], ...item.slice(1)]); } catch (error) { throw new NovaError(`Expression reguliere invalide : ${error.message}`); } },
      replace: (pattern, replacement, input, flags = 'g') => { try { return String(input).replace(new RegExp(String(pattern), String(flags)), String(replacement)); } catch (error) { throw new NovaError(`Expression reguliere invalide : ${error.message}`); } },
      split: (pattern, input, flags = '') => String(input).split(make(pattern, flags)),
      escape: value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    });
  }
  if (name === 'statistics') {
    const numbers = values => { if (!Array.isArray(values) || !values.length || !values.every(Number.isFinite)) throw new NovaError('statistics attend une liste non vide de nombres finis'); return values; };
    const mean = values => numbers(values).reduce((a, b) => a + b, 0) / values.length;
    const variance = (values, sample) => { numbers(values); if (sample && values.length < 2) throw new NovaError('variance demande au moins deux valeurs'); const average = mean(values); return values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - (sample ? 1 : 0)); };
    return Object.freeze({
      mean, average: mean,
      median: values => { const sorted = [...numbers(values)].sort((a, b) => a - b); const middle = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2; },
      mode: values => { numbers(values); const counts = new Map(); for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1); return [...counts].sort((a, b) => b[1] - a[1])[0][0]; },
      variance: values => variance(values, true), stdev: values => Math.sqrt(variance(values, true)),
      populationVariance: values => variance(values, false), populationStdev: values => Math.sqrt(variance(values, false))
    });
  }
  if (name === 'url') return Object.freeze({
    parse: (value, base = null) => { const u = base == null ? new URL(String(value)) : new URL(String(value), String(base)); return { href: u.href, protocol: u.protocol, host: u.host, hostname: u.hostname, port: u.port, pathname: u.pathname, search: u.search, hash: u.hash, origin: u.origin }; },
    resolve: (value, base) => new URL(String(value), String(base)).href,
    encode: value => encodeURI(String(value)), decode: value => decodeURI(String(value)),
    encodeComponent: value => encodeURIComponent(String(value)), decodeComponent: value => decodeURIComponent(String(value))
  });
  if (name === 'crypto') return Object.freeze({
    uuid: () => randomUUID(), hash: (value, algorithm = 'sha256') => { try { return createHash(String(algorithm)).update(String(value)).digest('hex'); } catch (error) { throw new NovaError(`Algorithme de hachage invalide : ${error.message}`); } },
    randomBytes: length => { if (!Number.isInteger(length) || length < 1 || length > 1_000_000) throw new NovaError('randomBytes attend une taille de 1 a 1000000'); return randomBytes(length).toString('hex'); },
    secureRandom: () => randomBytes(4).readUInt32BE(0) / 0x100000000
  });
  if (name === 'string') return Object.freeze({ asciiLowercase: 'abcdefghijklmnopqrstuvwxyz', asciiUppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', whitespace: ' \t\n\r\f\v' });
  if (name === 'collections') return Object.freeze({
    unique: values => uniqueValues(values), flatten: (values, depth = Infinity) => flattenValues(values, depth),
    chunk: (values, size) => { if (!Number.isInteger(size) || size < 1) throw new NovaError('chunk attend une taille positive'); const result = []; for (let i = 0; i < values.length; i += size) result.push(values.slice(i, i + size)); return result; },
    frequencies: values => { const result = Object.create(null); for (const value of values) { const key = String(value); result[key] = (result[key] ?? 0) + 1; } return result; },
    union: (...lists) => uniqueValues(lists.flat()),
    intersection: (first, ...others) => uniqueValues(first).filter(value => others.every(list => list.includes(value))),
    difference: (first, ...others) => uniqueValues(first).filter(value => others.every(list => !list.includes(value)))
  });
  if (name === 'console') return Object.freeze({
    log: (...values) => console.log(...values.map(format)),
    warn: (...values) => console.warn(...values.map(format)),
    error: (...values) => console.error(...values.map(format)),
    clear: () => { if (process.stdout.isTTY) console.clear(); return null; }
  });
  if (name === 'checks') return Object.freeze({
    ok: (condition, message = 'Assertion echouee') => { if (!novaTruthy(condition)) throw new NovaError(String(message)); return true; },
    equal: (actual, expected, message = null) => { if (!isDeepStrictEqual(actual, expected)) throw new NovaError(message == null ? `Valeurs differentes : ${format(actual)} !== ${format(expected)}` : String(message)); return true; },
    notEqual: (actual, expected, message = null) => { if (isDeepStrictEqual(actual, expected)) throw new NovaError(message == null ? `Les valeurs sont egales : ${format(actual)}` : String(message)); return true; },
    throws: async (callback, message = 'Une erreur etait attendue') => { if (typeof callback !== 'function') throw new NovaError('checks.throws attend une fonction'); try { await callback(); } catch { return true; } throw new NovaError(String(message)); }
  });
  return null;
}

function typeOfValue(value) { return value === null ? 'NoneType' : Array.isArray(value) ? 'list' : typeof value === 'object' ? 'dict' : typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'bool' : typeof value; }
function novaTruthy(value) {
  if (value == null || value === false || value === 0 || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
}

function makeGlobal(cliArgs = [], pythonStyle = false) {
  const env = new Environment(null, pythonStyle);
  env.define('args', cliArgs, false);
  env.define('print', (...v) => console.log(...v.map(format)), false);
  env.define('input', async (prompt = '') => { const terminal = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) }); try { return await terminal.question(String(prompt)); } finally { terminal.close(); } }, false);
  env.define('sleep', ms => new Promise(resolve => setTimeout(resolve, Math.max(0, Number(ms)))), false);
  env.define('all', values => { if (!Array.isArray(values)) throw new NovaError('all attend une liste'); return values.every(novaTruthy); }, false);
  env.define('gather', values => { if (!Array.isArray(values)) throw new NovaError('gather attend une liste de promesses ou de valeurs'); return Promise.all(values); }, false);
  env.define('race', values => Promise.race(values), false);
  env.define('len', value => { if (typeof value === 'string' || Array.isArray(value)) return value.length; if (value && typeof value === 'object') return Object.keys(value).length; throw new NovaError('len attend une chaîne, une liste ou un objet'); }, false);
  env.define('str', value => format(value), false);
  env.define('int', value => { const n = Number(value); if (!Number.isFinite(n)) throw new NovaError('Conversion en entier impossible'); return Math.trunc(n); }, false);
  env.define('float', value => { const n = Number(value); if (Number.isNaN(n)) throw new NovaError('Conversion en nombre impossible'); return n; }, false);
  env.define('bool', value => novaTruthy(value), false);
  env.define('type', value => typeOfValue(value), false);
  env.define('number', value => { const n = Number(value); if (Number.isNaN(n)) throw new NovaError(`Conversion en nombre impossible : ${value}`); return n; }, false);
  env.define('assert', (condition, message = 'Assertion échouée') => { if (!novaTruthy(condition)) throw new NovaError(message); return null; }, false);
  env.define('range', (start, end = undefined, step = 1) => {
    if (end === undefined) { end = start; start = 0; }
    start = Number(start); end = Number(end); step = Number(step);
    if (![start, end, step].every(Number.isInteger) || step === 0) throw new NovaError('range attend des entiers et un pas non nul');
    const values = [];
    for (let n = start; step > 0 ? n < end : n > end; n += step) { if (values.length >= 1_000_000) throw new NovaError('range est limité à un million de valeurs'); values.push(n); }
    return values;
  }, false);
  env.define('push', (list, value) => { if (!Array.isArray(list)) throw new NovaError('push attend une liste'); list.push(value); return list; }, false);
  env.define('pop', list => { if (!Array.isArray(list)) throw new NovaError('pop attend une liste'); return list.length ? list.pop() : null; }, false);
  env.define('contains', (collection, value) => Array.isArray(collection) || typeof collection === 'string' ? collection.includes(value) : collection != null && typeof collection === 'object' && Object.hasOwn(collection, value), false);
  env.define('map', async (list, callback) => { if (!Array.isArray(list) || typeof callback !== 'function') throw new NovaError('map attend une liste et une fonction'); return Promise.all(list.map(value => callback(value))); }, false);
  env.define('filter', async (list, callback) => { if (!Array.isArray(list) || typeof callback !== 'function') throw new NovaError('filter attend une liste et une fonction'); const flags = await Promise.all(list.map(value => callback(value))); return list.filter((_, index) => novaTruthy(flags[index])); }, false);
  env.define('readText', async filename => fs.readFile(resolveNovaPath(filename), 'utf8'), false);
  env.define('writeText', async (filename, content) => { await fs.writeFile(resolveNovaPath(filename), String(content), 'utf8'); return null; }, false);
  env.define('typeOf', value => value === null ? 'null' : Array.isArray(value) ? 'list' : typeof value, false);
  env.define('keys', value => { if (value == null || typeof value !== 'object') throw new NovaError('keys attend un objet'); return Object.keys(value); }, false);
  env.define('sum', (list, start = 0) => { if (!Array.isArray(list)) throw new NovaError('sum attend une liste'); return list.reduce((a, b) => a + b, start); }, false);
  env.define('min', (...values) => { const items = values.length === 1 && (Array.isArray(values[0]) || typeof values[0] === 'string') ? Array.from(values[0]) : values; if (!items.length || !items.every(x => typeof x === typeof items[0] && ['number', 'string'].includes(typeof x))) throw new NovaError('min attend des nombres ou des chaînes comparables'); return items.reduce((a, b) => a < b ? a : b); }, false);
  env.define('max', (...values) => { const items = values.length === 1 && (Array.isArray(values[0]) || typeof values[0] === 'string') ? Array.from(values[0]) : values; if (!items.length || !items.every(x => typeof x === typeof items[0] && ['number', 'string'].includes(typeof x))) throw new NovaError('max attend des nombres ou des chaînes comparables'); return items.reduce((a, b) => a > b ? a : b); }, false);
  env.define('abs', value => { if (typeof value !== 'number') throw new NovaError('abs attend un nombre'); return Math.abs(value); }, false);
  env.define('sqrt', value => { if (typeof value !== 'number' || value < 0) throw new NovaError('sqrt attend un nombre positif ou nul'); return Math.sqrt(value); }, false);
  env.define('round', (value, digits = 0) => { if (typeof value !== 'number' || !Number.isInteger(digits)) throw new NovaError('round attend un nombre et un nombre de décimales entier'); const factor = 10 ** digits; return Math.round(value * factor) / factor; }, false);
  env.define('jsonEncode', value => JSON.stringify(value), false);
  env.define('jsonDecode', value => { try { return JSON.parse(String(value)); } catch { throw new NovaError('JSON invalide'); } }, false);
  env.define('upper', value => { if (typeof value !== 'string') throw new NovaError('upper attend une chaîne'); return value.toUpperCase(); }, false);
  env.define('lower', value => { if (typeof value !== 'string') throw new NovaError('lower attend une chaîne'); return value.toLowerCase(); }, false);
  env.define('trim', value => { if (typeof value !== 'string') throw new NovaError('trim attend une chaîne'); return value.trim(); }, false);
  env.define('split', (value, separator) => { if (typeof value !== 'string' || typeof separator !== 'string') throw new NovaError('split attend une chaîne et un séparateur'); return value.split(separator); }, false);
  env.define('join', (list, separator = ',') => { if (!Array.isArray(list) || typeof separator !== 'string') throw new NovaError('join attend une liste et un séparateur texte'); return list.map(format).join(separator); }, false);
  env.define('replace', (value, search, replacement) => { if ([value, search, replacement].some(x => typeof x !== 'string')) throw new NovaError('replace attend trois chaînes'); return value.replaceAll(search, replacement); }, false);
  env.define('startsWith', (value, prefix) => { if (typeof value !== 'string' || typeof prefix !== 'string') throw new NovaError('startsWith attend deux chaînes'); return value.startsWith(prefix); }, false);
  env.define('endsWith', (value, suffix) => { if (typeof value !== 'string' || typeof suffix !== 'string') throw new NovaError('endsWith attend deux chaînes'); return value.endsWith(suffix); }, false);
  env.define('reverse', value => { if (Array.isArray(value)) return [...value].reverse(); if (typeof value === 'string') return Array.from(value).reverse().join(''); throw new NovaError('reverse attend une liste ou une chaîne'); }, false);
  env.define('sort', list => { if (!Array.isArray(list)) throw new NovaError('sort attend une liste'); return sortValues(list); }, false);
  env.define('sorted', list => { if (!Array.isArray(list) && typeof list !== 'string') throw new NovaError('sorted attend une liste ou une chaîne'); return sortValues(Array.from(list)); }, false);
  env.define('reversed', value => Array.isArray(value) ? [...value].reverse() : typeof value === 'string' ? Array.from(value).reverse().join('') : (() => { throw new NovaError('reversed attend une liste ou une chaîne'); })(), false);
  env.define('enumerate', (value, start = 0) => { if (!Array.isArray(value) && typeof value !== 'string') throw new NovaError('enumerate attend une liste ou une chaîne'); return Array.from(value, (item, index) => [index + Number(start), item]); }, false);
  env.define('zip', (...values) => { if (values.some(value => !Array.isArray(value) && typeof value !== 'string')) throw new NovaError('zip attend des listes ou des chaînes'); const arrays = values.map(value => Array.from(value)); const size = arrays.length ? Math.min(...arrays.map(value => value.length)) : 0; return Array.from({ length: size }, (_, i) => arrays.map(value => value[i])); }, false);
  env.define('any', values => { if (!Array.isArray(values)) throw new NovaError('any attend une liste'); return values.some(novaTruthy); }, false);
  env.define('ord', value => { if (typeof value !== 'string' || Array.from(value).length !== 1) throw new NovaError('ord attend une chaîne d’un seul caractère'); return value.codePointAt(0); }, false);
  env.define('chr', value => { if (!Number.isInteger(value) || value < 0 || value > 0x10ffff) throw new NovaError('chr attend un code Unicode valide'); return String.fromCodePoint(value); }, false);
  env.define('pow', (a, b, mod = null) => mod == null ? a ** b : ((a ** b) % mod + mod) % mod, false);
  env.define('divmod', (a, b) => { if (typeof a !== 'number' || typeof b !== 'number' || b === 0) throw new NovaError('divmod attend deux nombres et un diviseur non nul'); return [Math.floor(a / b), a % b]; }, false);
  env.define('isinstance', (value, kind) => { const typeName = typeOfValue(value); const names = Array.isArray(kind) ? kind : [kind]; const aliases = { int: 'number', float: 'number', str: 'string', list: 'list', dict: 'dict', None: 'NoneType', bool: 'bool' }; return names.some(name => (aliases[name] ?? name) === typeName); }, false);
  env.define('repr', value => typeof value === 'string' ? JSON.stringify(value) : value === null && pythonStyle ? 'None' : format(value), false);
  env.define('list', value => value == null ? [] : Array.isArray(value) ? [...value] : typeof value === 'string' ? Array.from(value) : value && typeof value === 'object' ? Object.keys(value) : (() => { throw new NovaError('list attend une collection ou une chaîne'); })(), false);
  env.define('dict', value => {
    const result = Object.create(null);
    if (value == null) return result;
    if (Array.isArray(value)) { for (const pair of value) { if (!Array.isArray(pair) || pair.length !== 2) throw new NovaError('dict attend une liste de paires [clé, valeur]'); result[pair[0]] = pair[1]; } return result; }
    if (typeof value !== 'object') throw new NovaError('dict attend un objet ou une liste de paires');
    return Object.assign(result, value);
  }, false);
  env.define('set', (value = null) => { if (value == null) return []; if (!Array.isArray(value) && typeof value !== 'string') throw new NovaError('set attend une liste ou une chaîne'); return uniqueValues(Array.from(value)); }, false);
  env.define('product', (values, start = 1) => { if (!Array.isArray(values) || !values.every(value => typeof value === 'number')) throw new NovaError('product attend une liste de nombres'); return values.reduce((total, value) => total * value, start); }, false);
  env.define('reduce', async (...args) => {
    const [values, callback] = args; if (!Array.isArray(values) || typeof callback !== 'function') throw new NovaError('reduce attend une liste et une fonction');
    if (!values.length && args.length < 3) throw new NovaError('reduce ne peut pas reduire une liste vide sans valeur initiale');
    let result = args.length >= 3 ? args[2] : values[0], start = args.length >= 3 ? 0 : 1;
    for (let i = start; i < values.length; i++) result = await callback(result, values[i]);
    return result;
  }, false);
  env.define('flatten', (values, depth = Infinity) => { if (!Array.isArray(values) || !(depth === Infinity || Number.isInteger(depth) && depth >= 0)) throw new NovaError('flatten attend une liste et une profondeur positive'); return flattenValues(values, depth); }, false);
  env.define('unique', values => { if (!Array.isArray(values) && typeof values !== 'string') throw new NovaError('unique attend une liste ou une chaîne'); return uniqueValues(Array.from(values)); }, false);
  env.define('chunk', (values, size) => { if (!Array.isArray(values) || !Number.isInteger(size) || size < 1) throw new NovaError('chunk attend une liste et une taille positive'); const result = []; for (let i = 0; i < values.length; i += size) result.push(values.slice(i, i + size)); return result; }, false);
  env.define('groupBy', async (values, callback) => { if (!Array.isArray(values) || typeof callback !== 'function') throw new NovaError('groupBy attend une liste et une fonction'); const result = Object.create(null); for (const value of values) { const key = String(await callback(value)); (result[key] ??= []).push(value); } return result; }, false);
  env.define('find', (collection, value) => { if (Array.isArray(collection) || typeof collection === 'string') return collection.indexOf(value); throw new NovaError('find attend une liste ou une chaîne'); }, false);
  env.define('count', (collection, value) => { if (Array.isArray(collection)) return collection.filter(item => item === value).length; if (typeof collection === 'string') { const part = String(value); return part === '' ? Array.from(collection).length + 1 : collection.split(part).length - 1; } throw new NovaError('count attend une liste ou une chaîne'); }, false);
  env.define('values', value => { if (value == null || typeof value !== 'object') throw new NovaError('values attend un objet'); return Object.values(value); }, false);
  env.define('entries', value => { if (value == null || typeof value !== 'object') throw new NovaError('entries attend un objet'); return Object.entries(value).map(([key, item]) => [key, item]); }, false);
  env.define('hasKey', (value, key) => value != null && typeof value === 'object' && Object.hasOwn(value, key), false);
  env.define('merge', (...values) => { const result = Object.create(null); for (const value of values) { if (value == null || typeof value !== 'object' || Array.isArray(value)) throw new NovaError('merge attend des objets'); Object.assign(result, value); } return result; }, false);
  env.define('clamp', (value, low, high) => { if (![value, low, high].every(Number.isFinite) || low > high) throw new NovaError('clamp attend trois nombres et une limite basse inferieure a la haute'); return Math.min(high, Math.max(low, value)); }, false);
  env.define('sign', value => { if (!Number.isFinite(value)) throw new NovaError('sign attend un nombre fini'); return Math.sign(value); }, false);
  env.define('gcd', (...values) => { if (values.length < 2 || !values.every(Number.isSafeInteger)) throw new NovaError('gcd attend au moins deux entiers'); return values.reduce(integerGcd); }, false);
  env.define('lcm', (...values) => { if (values.length < 2 || !values.every(Number.isSafeInteger)) throw new NovaError('lcm attend au moins deux entiers'); return values.reduce((a, b) => a === 0 || b === 0 ? 0 : Math.abs((a / integerGcd(a, b)) * b)); }, false);
  env.define('factorial', value => { if (!Number.isInteger(value) || value < 0 || value > 170) throw new NovaError('factorial attend un entier entre 0 et 170'); let result = 1; for (let i = 2; i <= value; i++) result *= i; return result; }, false);
  env.define('isNaN', value => typeof value === 'number' && Number.isNaN(value), false);
  env.define('isFinite', value => typeof value === 'number' && Number.isFinite(value), false);
  env.define('log', (value, base = Math.E) => { if (!(value > 0) || !(base > 0) || base === 1) throw new NovaError('log attend un nombre positif et une base positive differente de 1'); return Math.log(value) / Math.log(base); }, false);
  env.define('log10', value => { if (!(value > 0)) throw new NovaError('log10 attend un nombre positif'); return Math.log10(value); }, false);
  env.define('sin', value => Math.sin(Number(value)), false); env.define('cos', value => Math.cos(Number(value)), false); env.define('tan', value => Math.tan(Number(value)), false);
  env.define('degrees', value => Number(value) * 180 / Math.PI, false); env.define('radians', value => Number(value) * Math.PI / 180, false);
  env.define('capitalize', value => { if (typeof value !== 'string') throw new NovaError('capitalize attend une chaîne'); const chars = Array.from(value); return chars.length ? chars[0].toLocaleUpperCase() + chars.slice(1).join('') : ''; }, false);
  env.define('title', value => { if (typeof value !== 'string') throw new NovaError('title attend une chaîne'); return value.replace(/(^|\s)(\p{L})/gu, (_, gap, letter) => gap + letter.toLocaleUpperCase()); }, false);
  env.define('isAlpha', value => typeof value === 'string' && value.length > 0 && /^\p{L}+$/u.test(value), false);
  env.define('isDigit', value => typeof value === 'string' && value.length > 0 && /^\p{N}+$/u.test(value), false);
  env.define('isAlnum', value => typeof value === 'string' && value.length > 0 && /^[\p{L}\p{N}]+$/u.test(value), false);
  env.define('isSpace', value => typeof value === 'string' && value.length > 0 && /^\s+$/u.test(value), false);
  env.define('padStart', (value, width, fill = ' ') => { if (typeof value !== 'string') throw new NovaError('padStart attend une chaîne'); return padString(value, width, fill, 'left'); }, false);
  env.define('padEnd', (value, width, fill = ' ') => { if (typeof value !== 'string') throw new NovaError('padEnd attend une chaîne'); return padString(value, width, fill, 'right'); }, false);
  env.define('splitLines', value => { if (typeof value !== 'string') throw new NovaError('splitLines attend une chaîne'); return value.split(/\r?\n/); }, false);
  env.define('slice', (value, start, end = undefined) => { if (!Array.isArray(value) && typeof value !== 'string') throw new NovaError('slice attend une liste ou une chaîne'); return end === undefined ? value.slice(start) : value.slice(start, end); }, false);
  env.define('repeat', (value, count) => { if (!Number.isInteger(count) || count < 0 || count > 1_000_000) throw new NovaError('repeat attend un nombre de répétitions entre 0 et un million'); if (typeof value === 'string') return value.repeat(count); if (Array.isArray(value)) return Array.from({ length: count }, () => value).flat(); throw new NovaError('repeat attend une chaîne ou une liste'); }, false);
  env.define('first', value => { if (typeof value !== 'string' && !Array.isArray(value)) throw new NovaError('first attend une liste ou une chaîne'); return value.length ? value[0] : null; }, false);
  env.define('last', value => { if (typeof value !== 'string' && !Array.isArray(value)) throw new NovaError('last attend une liste ou une chaîne'); return value.length ? value[value.length - 1] : null; }, false);
  env.define('isEmpty', value => value == null || (typeof value === 'string' || Array.isArray(value) ? value.length === 0 : typeof value === 'object' ? Object.keys(value).length === 0 : false), false);
  env.define('copy', value => { try { return structuredClone(value); } catch { throw new NovaError('copy attend une valeur qui peut etre copiee'); } }, false);
  env.define('toJson', (value, indent = 0) => JSON.stringify(value, null, indent), false);
  env.define('fromJson', value => { try { return JSON.parse(String(value)); } catch { throw new NovaError('JSON invalide'); } }, false);
  env.define('readJson', async filename => { try { return JSON.parse(await fs.readFile(resolveNovaPath(filename), 'utf8')); } catch (error) { throw new NovaError(`Lecture JSON impossible : ${error.message}`); } }, false);
  env.define('writeJson', async (filename, value, indent = 2) => { await fs.writeFile(resolveNovaPath(filename), JSON.stringify(value, null, indent) + '\n', 'utf8'); return null; }, false);
  env.define('appendText', async (filename, content) => { await fs.appendFile(resolveNovaPath(filename), String(content), 'utf8'); return null; }, false);
  env.define('pwd', () => process.cwd(), false);
  env.define('home', () => os.homedir(), false);
  env.define('cd', target => { try { return changeNovaDirectory(target); } catch (error) { throw new NovaError(`cd impossible : ${error.message}`); } }, false);
  env.define('up', (levels = 1) => moveNovaUp(levels), false);
  env.define('back', () => changeNovaDirectory('-'), false);
  env.define('ls', (target = '.', details = false) => listDirectory(target, Boolean(details)), false);
  env.define('tree', (target = '.', maxDepth = 2) => directoryTree(target, maxDepth), false);
  env.define('makeDir', async (target, recursive = true) => { await fs.mkdir(resolveNovaPath(target), { recursive: Boolean(recursive) }); return null; }, false);
  env.define('touch', async (target, content = '') => { const handle = await fs.open(resolveNovaPath(target), 'a'); try { if (content !== '') await handle.writeFile(String(content), 'utf8'); } finally { await handle.close(); } return null; }, false);
  env.define('exists', async target => { try { await fs.access(resolveNovaPath(target)); return true; } catch { return false; } }, false);
  env.define('isFile', async target => { try { return (await fs.stat(resolveNovaPath(target))).isFile(); } catch { return false; } }, false);
  env.define('isDirectory', async target => { try { return (await fs.stat(resolveNovaPath(target))).isDirectory(); } catch { return false; } }, false);
  env.define('removeFile', async target => { await fs.unlink(resolveNovaPath(target)); return null; }, false);
  env.define('removeDir', async (target, recursive = false) => { if (recursive) await fs.rm(resolveNovaPath(target), { recursive: true }); else await fs.rmdir(resolveNovaPath(target)); return null; }, false);
  env.define('copyFile', async (source, destination) => { await fs.copyFile(resolveNovaPath(source), resolveNovaPath(destination)); return null; }, false);
  env.define('moveFile', async (source, destination) => { await fs.rename(resolveNovaPath(source), resolveNovaPath(destination)); return null; }, false);
  env.define('fileSize', async target => (await fs.stat(resolveNovaPath(target))).size, false);
  env.define('readLines', async target => { const text = await fs.readFile(resolveNovaPath(target), 'utf8'); const lines = text.split(/\r?\n/); if (lines.at(-1) === '') lines.pop(); return lines; }, false);
  env.define('writeLines', async (target, lines) => { if (!Array.isArray(lines) || !lines.every(line => typeof line === 'string')) throw new NovaError('writeLines attend une liste de textes'); await fs.writeFile(resolveNovaPath(target), lines.length ? lines.join('\n') + '\n' : '', 'utf8'); return null; }, false);
  env.define('joinPath', (...parts) => path.join(...parts.map(String)), false);
  env.define('resolvePath', (...parts) => parts.length ? path.resolve(...parts.map(expandNovaPath)) : process.cwd(), false);
  env.define('basename', target => path.basename(String(target)), false); env.define('dirname', target => path.dirname(String(target)), false);
  env.define('extension', target => path.extname(String(target)), false);
  env.define('relativePath', (from, to) => path.relative(resolveNovaPath(from), resolveNovaPath(to)), false);
  env.define('isAbsolute', target => path.isAbsolute(String(target)), false);
  env.define('getEnv', (name, fallback = null) => process.env[String(name)] ?? fallback, false);
  env.define('setEnv', (name, value) => { process.env[String(name)] = String(value); return null; }, false);
  env.define('platform', () => process.platform, false);
  env.define('cpuCount', () => os.availableParallelism?.() ?? os.cpus().length, false);
  env.define('random', () => Math.random(), false);
  env.define('randomInt', (minimum, maximum) => { if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum > maximum) throw new NovaError('randomInt attend deux entiers dans l ordre croissant'); return minimum + Math.floor(Math.random() * (maximum - minimum + 1)); }, false);
  env.define('randomChoice', values => { if (!Array.isArray(values) || !values.length) throw new NovaError('randomChoice attend une liste non vide'); return values[Math.floor(Math.random() * values.length)]; }, false);
  env.define('shuffle', values => { if (!Array.isArray(values)) throw new NovaError('shuffle attend une liste'); const copy = [...values]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; }, false);
  env.define('uuid', () => randomUUID(), false);
  env.define('hash', (value, algorithm = 'sha256') => { try { return createHash(String(algorithm)).update(String(value)).digest('hex'); } catch (error) { throw new NovaError(`Algorithme de hachage invalide : ${error.message}`); } }, false);
  env.define('timestamp', () => Date.now(), false);
  env.define('isoTime', () => new Date().toISOString(), false);
  env.define('floor', value => Math.floor(Number(value)), false); env.define('ceil', value => Math.ceil(Number(value)), false); env.define('trunc', value => Math.trunc(Number(value)), false);
  env.define('exp', value => Math.exp(Number(value)), false); env.define('log2', value => Math.log2(Number(value)), false); env.define('hypot', (...values) => Math.hypot(...values.map(Number)), false);
  env.define('asin', value => Math.asin(Number(value)), false); env.define('acos', value => Math.acos(Number(value)), false); env.define('atan', value => Math.atan(Number(value)), false); env.define('atan2', (y, x) => Math.atan2(Number(y), Number(x)), false);
  env.define('isString', value => typeof value === 'string', false); env.define('isNumber', value => typeof value === 'number', false); env.define('isList', Array.isArray, false); env.define('isDict', value => value !== null && typeof value === 'object' && !Array.isArray(value), false);
  env.define('parseInt', (value, radix = 10) => { if (!Number.isInteger(radix) || radix < 2 || radix > 36) throw new NovaError('parseInt attend une base entre 2 et 36'); const result = globalThis.parseInt(String(value), radix); if (Number.isNaN(result)) throw new NovaError('Conversion en entier impossible'); return result; }, false);
  env.define('parseFloat', value => { const result = globalThis.parseFloat(String(value)); if (Number.isNaN(result)) throw new NovaError('Conversion en nombre impossible'); return result; }, false);
  env.define('average', values => { if (!Array.isArray(values) || !values.length || !values.every(Number.isFinite)) throw new NovaError('average attend une liste non vide de nombres finis'); return values.reduce((a, b) => a + b, 0) / values.length; }, false);
  env.define('median', values => { if (!Array.isArray(values) || !values.length || !values.every(Number.isFinite)) throw new NovaError('median attend une liste non vide de nombres finis'); const sorted = [...values].sort((a, b) => a - b); const middle = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2; }, false);
  env.define('trimStart', value => { if (typeof value !== 'string') throw new NovaError('trimStart attend une chaîne'); return value.trimStart(); }, false);
  env.define('trimEnd', value => { if (typeof value !== 'string') throw new NovaError('trimEnd attend une chaîne'); return value.trimEnd(); }, false);
  env.define('words', value => { if (typeof value !== 'string') throw new NovaError('words attend une chaîne'); return value.trim().split(/\s+/).filter(Boolean); }, false);
  env.define('parallelMap', parallelMap, false);
  return env;
}
async function parallelMap(values, callback) {
  if (!Array.isArray(values) || typeof callback !== 'function' || !callback.__novaLambda) throw new NovaError('parallelMap attend une liste et une fonction anonyme Nova');
  if (callback.__novaLambda.node.params.length !== 1) throw new NovaError('La fonction de parallelMap doit prendre exactement un paramètre');
  if (values.length === 0) return [];
  const cores = Math.max(1, os.availableParallelism?.() ?? os.cpus().length);
  const workerCount = Math.min(cores, values.length);
  const captures = callback.__novaLambda.closure.captureValues();
  try { structuredClone(captures); } catch { throw new NovaError('Les variables capturées par parallelMap doivent être des valeurs de données transférables'); }
  const groups = Array.from({ length: workerCount }, () => []);
  values.forEach((value, index) => groups[index % workerCount].push({ index, value }));
  const results = new Array(values.length);
  await Promise.all(groups.map(group => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { novaParallel: true, callback: callback.__novaLambda.node, captures, group } });
    worker.once('message', message => { if (message.error) reject(new NovaError(message.error)); else { for (const [index, value] of message.values) results[index] = value; resolve(); } });
    worker.once('error', reject);
    worker.once('exit', code => { if (code !== 0) reject(new NovaError(`Worker Nova terminé avec le code ${code}`)); });
  })));
  return results;
}
async function runParallelWorker() {
  try {
    const { callback, captures, group } = workerData;
    const closure = makeGlobal();
    for (const [name, value] of Object.entries(captures)) closure.define(name, value, false);
    const fn = await evaluate({ ...callback, kind: 'lambda' }, closure);
    const values = [];
    for (const { index, value } of group) values.push([index, await fn(value)]);
    parentPort.postMessage({ values });
  } catch (error) { parentPort.postMessage({ error: error?.message ?? String(error) }); }
}
function format(v) { if (v === null) return 'null'; if (Array.isArray(v)) return `[${v.map(format).join(', ')}]`; if (typeof v === 'string') return v; if (typeof v === 'object') return JSON.stringify(v); return String(v); }
async function run(source, filename = '<entrée>', cliArgs = []) {
  try {
    const ast = parseSource(source);
    if (filename === '<commande>') ast.pythonStyle = true;
    checkProgram(ast);
    const env = makeGlobal(cliArgs, ast.pythonStyle);
    for (const statement of ast.filter(item => item.kind === 'import')) {
      if (!Object.hasOwn(STANDARD_MODULE_EXPORTS, statement.source)) throw new NovaError('Les imports de fichiers ne sont pas disponibles avec -c.');
      const standard = createStandardModule(statement.source, cliArgs);
      if (statement.namespace) env.bindImport(statement.alias, standard);
      else for (const { name, alias } of importEntries(statement)) env.bindImport(alias, standard[name]);
    }
    await execute(ast, env);
    if (env.values.has('main')) await env.get('main')();
  } catch (e) {
    if (e instanceof NovaError) throw new Error(`${filename}: ${e.message}`);
    throw new Error(`${filename}: ${e?.message ?? String(e)}`);
  }
}

async function findPackage(startDirectory) {
  let directory = path.resolve(startDirectory);
  for (;;) {
    const file = path.join(directory, 'nova.package.json');
    try { return { root: directory, config: JSON.parse(await fs.readFile(file, 'utf8')) }; }
    catch (error) { if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error; }
    const parent = path.dirname(directory); if (parent === directory) return null; directory = parent;
  }
}
async function resolveModule(specifier, importer) {
  if (specifier.startsWith('.') || path.isAbsolute(specifier)) return path.resolve(path.dirname(importer), specifier);
  if (Object.hasOwn(STANDARD_MODULE_EXPORTS, specifier)) return specifier;
  const project = await findPackage(path.dirname(importer));
  const [packageName, ...subpath] = specifier.replaceAll('.', '/').split('/');
  const base = project?.config?.dependencies?.[packageName];
  if (!base) throw new NovaError(`Module « ${specifier} » introuvable. Ajoute-le avec nova pkg add.`);
  let target = path.resolve(project.root, base, ...subpath);
  try { if ((await fs.stat(target)).isDirectory()) target = path.join(target, 'main.nova'); } catch { /* l'erreur de lecture indiquera le chemin */ }
  return target;
}
function importEntries(statement) {
  return (statement.names ?? []).map(entry => typeof entry === 'string' ? { name: entry, alias: entry } : entry);
}
async function checkModuleGraph(filename, cache = new Map(), visiting = new Set()) {
  const full = path.resolve(filename);
  if (cache.has(full)) return cache.get(full);
  if (visiting.has(full)) throw new NovaError(`Cycle d’import détecté dans « ${full} »`);
  visiting.add(full);
  const source = await fs.readFile(full, 'utf8');
  const ast = parseSource(source);
  const imported = new Map();
  for (const statement of ast.filter(s => s.kind === 'import')) {
    const standardExports = STANDARD_MODULE_EXPORTS[statement.source];
    if (standardExports) {
      if (statement.namespace) continue;
      for (const { name, alias } of importEntries(statement)) {
        if (!standardExports.includes(name)) throw new NovaError('Le module « ' + statement.source + ' » ne fournit pas « ' + name + ' »', statement.token);
        if (imported.has(alias)) throw new NovaError('Import en double de « ' + alias + ' »', statement.token);
        imported.set(alias, { type: 'any', callable: { min: 0, max: Infinity, returnType: 'any' } });
      }
      continue;
    }
    const dependency = await resolveModule(statement.source, full);
    if (typeof dependency !== 'string') throw new NovaError('Résolution de module impossible : ' + statement.source, statement.token);
    const exports = await checkModuleGraph(dependency, cache, visiting);
    if (statement.namespace) {
      if (imported.has(statement.alias)) throw new NovaError('Import en double de « ' + statement.alias + ' »', statement.token);
      imported.set(statement.alias, { type: 'object' });
    } else for (const { name, alias } of importEntries(statement)) {
      if (!exports.has(name)) throw new NovaError('Le module « ' + statement.source + ' » n’exporte pas « ' + name + ' »', statement.token);
      if (imported.has(alias)) throw new NovaError('Import en double de « ' + alias + ' »', statement.token);
      imported.set(alias, exports.get(name));
    }
  }
  const scope = checkProgram(ast, imported);
  const exports = new Map(); for (const statement of ast) if (statement.exported) exports.set(statement.name, scope.local(statement.name));
  visiting.delete(full); cache.set(full, exports); return exports;
}
async function loadModule(filename, cache = new Map(), visiting = new Set(), cliArgs = []) {
  const full = path.resolve(filename);
  if (cache.has(full)) return cache.get(full);
  if (visiting.has(full)) throw new NovaError(`Cycle d’import détecté dans « ${full} »`);
  visiting.add(full);
  const source = await fs.readFile(full, 'utf8');
  const ast = parseSource(source);
  const env = makeGlobal(cliArgs, ast.pythonStyle);
  for (const statement of ast.filter(s => s.kind === 'import')) {
    if (Object.hasOwn(STANDARD_MODULE_EXPORTS, statement.source)) {
      const standard = createStandardModule(statement.source, cliArgs);
      if (statement.namespace) env.bindImport(statement.alias, standard);
      else for (const { name, alias } of importEntries(statement)) env.bindImport(alias, standard[name]);
      continue;
    }
    const dependency = await loadModule(await resolveModule(statement.source, full), cache, visiting, cliArgs);
    if (statement.namespace) env.bindImport(statement.alias, Object.fromEntries(dependency.exports));
    else for (const { name, alias } of importEntries(statement)) {
      if (!dependency.exports.has(name)) throw new NovaError('Le module « ' + statement.source + ' » n’exporte pas « ' + name + ' »', statement.token);
      env.bindImport(alias, dependency.exports.get(name));
    }
  }
  await execute(ast, env);
  const exports = new Map(); for (const statement of ast) if (statement.exported) exports.set(statement.name, env.get(statement.name));
  const loaded = { env, exports }; visiting.delete(full); cache.set(full, loaded); return loaded;
}
async function runFile(filename, cliArgs = []) {
  const full = await resolveInputFile(filename);
  await checkModuleGraph(full);
  const module = await loadModule(full, new Map(), new Set(), cliArgs);
  if (module.env.values.has('main')) await module.env.get('main')();
}
async function packageCommand(args) {
  const [action, ...rest] = args, file = path.resolve('nova.package.json');
  if (action === 'init') {
    try { await fs.access(file); throw new Error('Un fichier nova.package.json existe déjà ici.'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const name = path.basename(process.cwd()).toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
    await fs.writeFile(file, JSON.stringify({ name, version: '0.1.0', dependencies: {} }, null, 2) + '\n', 'utf8'); console.log(`Projet Nova initialisé : ${file}`); return;
  }
  let config; try { config = JSON.parse(await fs.readFile(file, 'utf8')); } catch { throw new Error('Aucun nova.package.json ici. Lance : nova pkg init'); }
  config.dependencies ??= {};
  if (action === 'add') {
    const [name, target] = rest; if (!name || !target) throw new Error('Utilisation : nova pkg add <nom> <dossier-ou-fichier>');
    const absolute = path.resolve(target); await fs.access(absolute); config.dependencies[name] = path.relative(process.cwd(), absolute) || '.';
    await fs.writeFile(file, JSON.stringify(config, null, 2) + '\n', 'utf8'); console.log(`Dépendance locale ajoutée : ${name} → ${config.dependencies[name]}`); return;
  }
  if (action === 'remove') {
    const [name] = rest; if (!name || !Object.hasOwn(config.dependencies, name)) throw new Error(`Dépendance inconnue : ${name ?? ''}`);
    delete config.dependencies[name]; await fs.writeFile(file, JSON.stringify(config, null, 2) + '\n', 'utf8'); console.log(`Dépendance retirée : ${name}`); return;
  }
  if (action === 'list') { const deps = Object.entries(config.dependencies); if (!deps.length) console.log('Aucune dépendance.'); else for (const [name, target] of deps) console.log(`${name} → ${target}`); return; }
  if (action === 'install') {
    for (const [name, target] of Object.entries(config.dependencies)) { const resolved = path.resolve(target); try { const stat = await fs.stat(resolved); if (stat.isDirectory()) await fs.access(path.join(resolved, 'main.nova')); } catch { throw new Error(`Paquet local manquant ou sans main.nova : ${name} (${target})`); } }
    await fs.writeFile(path.resolve('nova.lock.json'), JSON.stringify({ name: config.name, version: config.version, dependencies: config.dependencies }, null, 2) + '\n', 'utf8'); console.log('Paquets locaux vérifiés. nova.lock.json a été créé.'); return;
  }
  throw new Error('Commandes disponibles : pkg init, pkg add, pkg remove, pkg list, pkg install');
}

function cppType(type, token) {
  const types = { number: 'double', string: 'std::string', bool: 'bool', void: 'void' };
  if (!types[type]) throw new NovaError(`Le compilateur natif ne prend pas encore en charge le type ${type ?? 'non annoté'}`, token);
  return types[type];
}
function cppId(name) { return `nova_${name}`; }
function emitCppExpression(node) {
  switch (node.kind) {
    case 'literal': if (typeof node.value === 'string') return JSON.stringify(node.value); if (node.value === null) throw new NovaError('null n’est pas encore pris en charge par le compilateur natif', node.token); return String(node.value);
    case 'variable': return cppId(node.name);
    case 'unary': return `(${node.op}${emitCppExpression(node.value)})`;
    case 'binary': return `(${emitCppExpression(node.left)} ${node.op} ${emitCppExpression(node.right)})`;
    case 'call': {
      if (node.callee.kind === 'variable' && node.callee.name === 'print') return `nova_print(${node.args.map(emitCppExpression).join(', ')})`;
      if (node.callee.kind === 'variable' && node.callee.name === 'str') return `nova_str(${emitCppExpression(node.args[0])})`;
      if (node.callee.kind === 'variable') return `${cppId(node.callee.name)}(${node.args.map(emitCppExpression).join(', ')})`;
      throw new NovaError('Le compilateur natif accepte seulement les appels de fonctions nommées', node.token);
    }
    case 'assign': if (node.target.kind === 'variable') return `(${cppId(node.target.name)} = ${emitCppExpression(node.value)})`; throw new NovaError('Cette affectation n’est pas encore prise en charge en natif', node.token);
    default: throw new NovaError(`Expression non prise en charge en natif : ${node.kind}`, node.token);
  }
}
function emitCppStatements(statements, indent = '    ') {
  let out = '';
  for (const s of statements) {
    switch (s.kind) {
      case 'empty': break;
      case 'declare': out += `${indent}${s.type ? cppType(s.type, s.token) : 'auto'} ${s.mutable ? '' : 'const '}${cppId(s.name)} = ${emitCppExpression(s.value)};\n`; break;
      case 'expression': out += `${indent}${emitCppExpression(s.expr)};\n`; break;
      case 'return': out += `${indent}return${s.value ? ` ${emitCppExpression(s.value)}` : ''};\n`; break;
      case 'block': out += `${indent}{\n${emitCppStatements(s.body, indent + '    ')}${indent}}\n`; break;
      case 'if': out += `${indent}if (${emitCppExpression(s.test)}) {\n${emitCppStatements(s.yes, indent + '    ')}${indent}}${s.no.length ? ` else {\n${emitCppStatements(s.no, indent + '    ')}${indent}}` : ''}\n`; break;
      case 'while': out += `${indent}while (${emitCppExpression(s.test)}) {\n${emitCppStatements(s.body, indent + '    ')}${indent}}\n`; break;
      case 'break': out += `${indent}break;\n`; break;
      case 'continue': out += `${indent}continue;\n`; break;
      default: throw new NovaError(`Instruction non prise en charge en natif : ${s.kind}`, s.token);
    }
  }
  return out;
}
function emitCpp(ast) {
  const functions = ast.filter(s => s.kind === 'function');
  if (ast.some(s => s.kind === 'import' || (s.kind === 'declare' && s.exported))) throw new NovaError('Le compilateur natif ne prend pas encore en charge les imports et exports.');
  const entry = functions.find(f => f.name === 'main');
  if (!entry || entry.params.length) throw new NovaError('Le programme natif doit définir fn main() sans paramètre.');
  const emitFunction = fn => {
    const result = fn.name === 'main' ? 'int' : cppType(fn.returnType, fn.token);
    if (fn.name !== 'main' && fn.params.some(p => !p.type)) throw new NovaError(`Les paramètres de ${fn.name} doivent avoir un type pour la compilation native`, fn.token);
    const args = fn.params.map(p => `${cppType(p.type, p.token)} ${cppId(p.name)}`).join(', ');
    return `${result} ${fn.name === 'main' ? 'main' : cppId(fn.name)}(${args}) {\n${emitCppStatements(fn.body)}${fn.name === 'main' ? '    return 0;\n' : ''}}\n`;
  };
  const prototypes = functions.filter(f => f.name !== 'main').map(f => `${cppType(f.returnType, f.token)} ${cppId(f.name)}(${f.params.map(p => `${cppType(p.type, p.token)} ${cppId(p.name)}`).join(', ')});`).join('\n');
  return `#include <iostream>\n#include <sstream>\n#include <string>\n#include <utility>\ntemplate<class... T> void nova_print(T&&... values) { ((std::cout << std::forward<T>(values) << " "), ...); std::cout << "\\n"; }\ntemplate<class T> std::string nova_str(const T& value) { std::ostringstream out; out << value; return out.str(); }\n${prototypes}\n${functions.map(emitFunction).join('\n')}\n`;
}
function findNativeCompiler() {
  const candidates = process.platform === 'win32' ? ['clang++', 'g++', 'cl'] : ['clang++', 'g++'];
  for (const name of candidates) { const result = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [name], { encoding: 'utf8' }); if (result.status === 0) return name; }
  return null;
}
async function nativeCommand(command, args) {
  const input = args[0]; if (!input) throw new Error(`Utilisation : nova ${command} <fichier.nova> [sortie]`);
  const full = await resolveInputFile(input), source = await fs.readFile(full, 'utf8'), ast = parseSource(source);
  checkProgram(ast);
  const cpp = emitCpp(ast);
  const output = args[1] ? path.resolve(args[1]) : path.join(path.dirname(full), `${path.basename(full, '.nova')}.cpp`);
  await fs.writeFile(output, cpp, 'utf8');
  if (command === 'emit-cpp') { console.log(`C++ généré : ${output}`); return; }
  const compiler = findNativeCompiler();
  if (!compiler) { console.log(`C++ généré : ${output}\nAucun compilateur C++ (clang++/g++) détecté. Installe-en un puis relance « nova build ${input} ».`); return; }
  const executable = path.join(path.dirname(output), path.basename(output, '.cpp') + (process.platform === 'win32' ? '.exe' : ''));
  const commandLine = compiler === 'cl' ? ['/nologo', '/EHsc', '/std:c++17', `/Fe:${executable}`, output] : ['-std=c++17', '-O2', output, '-o', executable];
  const result = spawnSync(compiler, commandLine, { encoding: 'utf8', cwd: path.dirname(output) });
  if (result.status !== 0) throw new Error(`${result.stderr || result.stdout || `Échec de ${compiler}`}`);
  console.log(`Programme natif créé : ${executable}`);
}

function braceBalance(source) {
  let depth = 0, quote = '', escaped = false, comment = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i], next = source[i + 1];
    if (comment) { if (c === '\n') comment = false; continue; }
    if (quote) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === quote) quote = ''; continue; }
    if (c === '/' && next === '/') { comment = true; i++; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '{') depth++; else if (c === '}') depth--;
  }
  return depth;
}
function formatNovaSource(source) {
  let output = '', line = '', depth = 0, quote = '', escaped = false, comment = false;
  const flush = () => { const clean = line.trim(); if (clean) output += `${'    '.repeat(Math.max(0, depth))}${clean}\n`; line = ''; };
  for (let i = 0; i < source.length; i++) {
    const c = source[i], next = source[i + 1];
    if (quote) { line += c; if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === quote) quote = ''; continue; }
    if (comment) { if (c === '\n') { flush(); comment = false; } else line += c; continue; }
    if (c === '/' && next === '/') { line += '//'; i++; comment = true; continue; }
    if (c === '"' || c === "'") { line += c; quote = c; continue; }
    if (c === '{') { line = `${line.trimEnd()} {`; flush(); depth++; continue; }
    if (c === '}') { flush(); depth = Math.max(0, depth - 1); line = '}'; flush(); continue; }
    if (c === ',') { line = `${line.trimEnd()},`; flush(); continue; }
    if (c === ';') { line = `${line.trimEnd()};`; flush(); continue; }
    if (c === '\n' || c === '\r') { if (c === '\n') flush(); continue; }
    line += c;
  }
  flush();
  return output;
}
function pythonBlockPending(source) {
  const stack = []; let lastIndent = 0, lastHeader = false;
  for (const raw of source.split(/\r?\n/)) {
    const expanded = raw.replace(/\t/g, '    ');
    const code = expanded.trim();
    if (!code || code.startsWith('#')) continue;
    const indent = expanded.match(/^ */)[0].length;
    while (stack.length && indent <= stack.at(-1)) stack.pop();
    lastIndent = indent;
    lastHeader = /^(?:async\s+)?(?:def|if|elif|else|for|while)\b.*:\s*(?:#.*)?$/.test(code);
    if (lastHeader) stack.push(indent);
  }
  return stack.length > 0 && (lastHeader || lastIndent > stack.at(-1));
}

function replPathArgument(value) {
  const text = value.trim();
  if (text.length >= 2 && ((text[0] === '"' && text.at(-1) === '"') || (text[0] === "'" && text.at(-1) === "'"))) return text.slice(1, -1);
  return text;
}

async function handleReplCommand(line, env) {
  const match = /^\s*:(\S+)(?:\s+(.*))?$/.exec(line);
  if (!match) return false;
  const name = match[1].toLowerCase(), rest = match[2] ?? '';
  try {
    if (['q', 'quit', 'exit'].includes(name)) return 'quit';
    if (name === 'help') console.log('Commandes REPL : :cd [dossier], :cd - (precedent), :up [niveaux], :back, :pwd, :ls [dossier], :tree [dossier] [--depth n], :mkdir dossier, :commands, :clear, :q.');
    else if (name === 'commands') await commandsCommand([]);
    else if (name === 'pwd') console.log(process.cwd());
    else if (name === 'cd') console.log(rest.trim() ? await env.get('cd')(replPathArgument(rest)) : process.cwd());
    else if (name === 'up') { const levels = rest.trim() ? Number(rest.trim()) : 1; console.log(await env.get('up')(levels)); }
    else if (name === 'back') console.log(await env.get('back')());
    else if (name === 'ls') {
      const entries = await listDirectory(replPathArgument(rest) || '.', true);
      displayDirectoryEntries(entries, true);
    }
    else if (name === 'tree') {
      let target = '.', depth = 2;
      const depthOption = /(?:^|\s)--depth\s+(\d+)\s*$/.exec(rest);
      if (depthOption) { depth = Number(depthOption[1]); target = rest.slice(0, depthOption.index).trim() || '.'; }
      else if (rest.trim()) target = rest.trim();
      console.log(await directoryTree(replPathArgument(target), depth));
    }
    else if (name === 'mkdir') {
      const target = replPathArgument(rest);
      if (!target) throw new NovaError('Utilisation : :mkdir <dossier>');
      await env.get('makeDir')(target); console.log(`Dossier cree : ${resolveNovaPath(target)}`);
    }
    else if (name === 'clear') { if (process.stdout.isTTY) console.clear(); }
    else return false;
  } catch (error) { console.error(`Erreur Nova : ${error.message}`); }
  return true;
}

async function repl() {
  const terminal = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const env = makeGlobal([], true); let source = '';
  const checker = new CheckScope(); checker.pythonStyle = true;
  for (const [name, [min, max]] of Object.entries(BUILTIN_ARITY)) checker.define(name, { mutable: false, callable: { min, max } });
  checker.define('args', { mutable: false, type: 'list<string>' });
  console.log('Nova 0.10.0 — REPL interactif. Tape :help pour la navigation et :commands pour le guide.');
  terminal.setPrompt('nova> '); terminal.prompt();
  try {
    for await (const line of terminal) {
      if (!source && line.trim().startsWith(':')) {
        const handled = await handleReplCommand(line, env);
        if (handled === 'quit') { terminal.close(); break; }
        if (handled) { terminal.setPrompt('nova> '); terminal.prompt(); continue; }
      }
      source += `${line}\n`;
      const needsIndentedLine = line.trim() !== '' && pythonBlockPending(source);
      if (braceBalance(source) <= 0 && !needsIndentedLine) {
        try {
          const ast = parseSource(source);
          const submissionScope = new CheckScope(checker);
          submissionScope.pythonStyle = true;
          checkProgram(ast, new Map(), submissionScope);
          for (const [name, symbol] of submissionScope.symbols) checker.symbols.set(name, symbol);
          for (const statement of ast.filter(item => item.kind === 'import')) {
            if (!Object.hasOwn(STANDARD_MODULE_EXPORTS, statement.source)) throw new NovaError('Le REPL ne charge que les modules standard.');
            const standard = createStandardModule(statement.source);
            if (statement.namespace) env.bindImport(statement.alias, standard);
            else for (const { name, alias } of importEntries(statement)) env.bindImport(alias, standard[name]);
          }
          if (ast.length && ast.at(-1).kind === 'expression') {
            await execute(ast.slice(0, -1), env);
            const value = await evaluate(ast.at(-1).expr, env);
            if (value !== null && value !== undefined) console.log(format(value));
          } else await execute(ast, env);
        } catch (error) { console.error(`Erreur Nova : ${error.message}`); }
        source = '';
      }
      terminal.setPrompt(source ? '...> ' : 'nova> '); terminal.prompt();
    }
  } finally { terminal.close(); }
  console.log('Nova fermé.');
}
async function initProject(args) {
  const target = path.resolve(args[0] ?? '.');
  await fs.mkdir(target, { recursive: true });
  const config = path.join(target, 'nova.package.json'), entry = path.join(target, 'main.nova');
  for (const file of [config, entry]) { try { await fs.access(file); throw new Error(`Le fichier existe déjà : ${file}`); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
  const name = path.basename(target).toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  await fs.writeFile(config, JSON.stringify({ name, version: '0.1.0', dependencies: {} }, null, 2) + '\n', 'utf8');
  await fs.writeFile(entry, 'def main():\n    print("Bonjour depuis Nova !")\n', 'utf8');
  console.log(`Projet Nova créé dans : ${target}`);
  console.log('Lance-le avec : nova main.nova');
}
async function documentFile(filename) {
  const full = await resolveInputFile(filename); await checkModuleGraph(full);
  const ast = parseSource(await fs.readFile(full, 'utf8'));
  const declarations = ast.filter(s => s.kind === 'function' || s.kind === 'declare');
  console.log(`Documentation Nova — ${path.basename(full)}`);
  for (const s of declarations) {
    if (s.kind === 'function') console.log(`fonction ${s.name}(${s.params.map(p => `${p.name}${p.type ? `: ${p.type}` : ''}`).join(', ')})${s.returnType ? ` -> ${s.returnType}` : ''}${s.exported ? ' [exportée]' : ''}`);
    else console.log(`variable ${s.name}${s.type ? `: ${s.type}` : ''}${s.exported ? ' [exportée]' : ''}`);
  }
}
async function formatFile(filename, checkOnly = false) {
  const full = await resolveInputFile(filename), source = await fs.readFile(full, 'utf8');
  const ast = parseSource(source);
  if (ast.pythonStyle) { console.log('Le style Python est conservé tel quel par nova fmt.'); return; }
  const formatted = formatNovaSource(source);
  if (checkOnly) { if (formatted !== source) throw new Error(`${filename} n’est pas formaté. Lance nova fmt ${filename}`); console.log(`${filename} est déjà formaté.`); return; }
  await fs.writeFile(full, formatted, 'utf8'); console.log(`Fichier formaté : ${filename}`);
}

async function examplesCommand(args) {
  const directory = path.join(NOVA_HOME, 'examples');
  if (!args.length || args[0] === 'list') {
    const files = (await fs.readdir(directory)).filter(name => name.endsWith('.nova')).sort();
    console.log('Exemples Nova disponibles :');
    for (const file of files) console.log(`  ${path.basename(file, '.nova')}`);
    console.log('\nLance un exemple avec : nova examples <nom>');
    return;
  }
  const requested = path.extname(args[0]) ? args[0] : `${args[0]}.nova`;
  if (path.basename(requested) !== requested) throw new Error('Donne seulement le nom d’un exemple, sans chemin.');
  const file = path.join(directory, requested);
  try { if (!(await fs.stat(file)).isFile()) throw new Error(); }
  catch { throw new Error(`Exemple introuvable : ${args[0]}. Affiche la liste avec « nova examples »`); }
  await runFile(file, args.slice(1));
}

async function commandsCommand(args) {
  const filename = path.join(NOVA_HOME, 'COMMANDES.txt');
  const content = await fs.readFile(filename, 'utf8');
  if (!args.length) { console.log(content); return; }
  const query = args.join(' ').toLocaleLowerCase();
  const lines = content.split(/\r?\n/); let section = ''; const matches = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed && trimmed === trimmed.toLocaleUpperCase() && /[A-ZÀ-Þ]/u.test(trimmed)) section = trimmed;
    if (line.toLocaleLowerCase().includes(query)) matches.push((section ? section + '\n' : '') + line);
  }
  if (!matches.length) { console.log(`Aucune commande ne correspond a « ${args.join(' ')} ». Affiche tout le guide avec nova commands.`); return; }
  console.log(`Resultats pour « ${args.join(' ')} » :\n\n${matches.join('\n')}`);
}

async function directoryCliCommand(command, args) {
  if (command === 'pwd') { console.log(process.cwd()); return; }
  if (command === 'cd') {
    const requested = args.join(' ').trim();
    const destination = requested ? resolveNovaPath(requested) : process.cwd();
    try { changeNovaDirectory(requested || null); } catch (error) { throw new Error(`Dossier inaccessible : ${destination} (${error.message})`); }
    console.log(`Dossier courant dans Nova : ${process.cwd()}`);
    console.log('Tape :up ou :cd .. pour remonter, :ls pour voir le contenu et :q pour revenir au terminal.');
    await repl(); return;
  }
  if (command === 'ls') {
    const details = args.includes('--details');
    const target = args.filter(arg => arg !== '--details').join(' ').trim() || '.';
    displayDirectoryEntries(await listDirectory(target, true), details); return;
  }
  if (command === 'tree') {
    const remaining = [...args]; let depth = 2;
    const depthIndex = remaining.indexOf('--depth');
    if (depthIndex >= 0) {
      if (remaining[depthIndex + 1] === undefined) throw new Error('Utilisation : nova tree [dossier] [--depth nombre]');
      depth = Number(remaining[depthIndex + 1]); remaining.splice(depthIndex, 2);
    }
    console.log(await directoryTree(remaining.join(' ').trim() || '.', depth)); return;
  }
}

async function main(argv) {
  let [command, ...rest] = argv;
  if (!command) { await repl(); return; }
  const known = ['run', 'check', 'build', 'emit-cpp', 'pkg', 'help', '--help', '-h', 'version', '--version', '-v', 'repl', 'shell', 'cd', 'pwd', 'ls', 'tree', '-c', '--eval', '-m', 'init', 'doc', 'fmt', 'examples', 'commands'];
  if (!known.includes(command)) { rest.unshift(command); command = 'run'; }
  if (command === 'help' || command === '--help' || command === '-h') {
    console.log('Syntaxe Python inspiree : def, blocs indentés, compréhensions, chaînes formatées et imports math/json.');
    console.log('Nova 0.10.0 — commandes disponibles\n\n  nova [fichier.nova] [arguments...]   Lance un programme\n  nova run <fichier> [-- args...]      Lance explicitement un programme\n  nova -c <code>                       Execute du code directement\n  nova -m <module>                     Lance le main d’un module/paquet\n  nova                                  Ouvre le REPL interactif\n  nova shell                            Ouvre le REPL avec navigation de dossiers\n  nova cd <dossier>                    Ouvre Nova dans un dossier\n  nova pwd                             Affiche le dossier courant\n  nova ls [dossier]                    Liste les fichiers\n  nova tree [dossier] [--depth n]      Affiche l arborescence\n  nova commands [mot]                  Affiche le guide complet ou cherche une commande\n  nova examples                        Liste les exemples fournis\n  nova examples <nom>                  Lance un exemple fourni\n  nova check <fichier>                 Verifie syntaxe, noms et types\n  nova fmt <fichier> [--check]         Formate ou verifie le format\n  nova doc <fichier>                   Affiche la documentation\n  nova init [dossier]                  Cree un projet\n  nova build <fichier>                 Compile le sous-ensemble natif\n  nova emit-cpp <fichier> [sortie.cpp] Genere du C++17\n  nova pkg <init|add|remove|list|install> Gere les paquets locaux\n  nova --version                       Affiche la version\n\nLance Installer Nova.cmd une fois, puis ouvre un nouveau terminal pour utiliser nova partout.'); return;
  }
  if (command === '--version' || command === 'version' || command === '-v') { console.log('Nova 0.10.0'); return; }
  if (command === 'repl' || command === 'shell') { await repl(); return; }
  if (['cd', 'pwd', 'ls', 'tree'].includes(command)) { await directoryCliCommand(command, rest); return; }
  if (command === 'commands') { await commandsCommand(rest); return; }
  if (command === 'examples') { await examplesCommand(rest); return; }
  if (command === 'pkg') { await packageCommand(rest); return; }
  if (command === 'init') { await initProject(rest); return; }
  if (command === 'build' || command === 'emit-cpp') { await nativeCommand(command, rest); return; }
  if (command === '-c' || command === '--eval') { const [code, ...cliArgs] = rest; if (code === undefined) throw new Error('Utilisation : nova -c "code Nova"'); await run(code, '<commande>', cliArgs); return; }
  if (command === '-m') { const [moduleName, ...cliArgs] = rest; if (!moduleName) throw new Error('Utilisation : nova -m <module>'); const importer = path.join(process.cwd(), '__nova_entry__.nova'); const modulePath = await resolveModule(moduleName, importer); await runFile(modulePath, cliArgs); return; }
  if (command === 'doc') { if (!rest[0]) throw new Error('Utilisation : nova doc <fichier.nova>'); await documentFile(rest[0]); return; }
  if (command === 'fmt') { if (!rest[0]) throw new Error('Utilisation : nova fmt <fichier.nova> [--check]'); await formatFile(rest[0], rest.includes('--check')); return; }
  const file = command === 'run' || command === 'check' ? rest.shift() : rest.shift();
  if (!file) throw new Error(`Utilisation : nova ${command} <fichier.nova>`);
  const full = await resolveInputFile(file);
  if (command === 'check') { try { await checkModuleGraph(full); } catch (e) { throw new Error(`${file}: ${e.message}`); } console.log(`Vérification réussie : ${file}`); return; }
  if (command !== 'run') throw new Error(`Commande inconnue : ${command}. Affiche nova --help pour l’aide.`);
  const cliArgs = rest[0] === '--' ? rest.slice(1) : rest;
  try { await runFile(full, cliArgs); } catch (e) { throw new Error(`${file}: ${e.message}`); }
}

if (!isMainThread) {
  await runParallelWorker();
} else if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(e => { console.error(`Erreur Nova : ${e.message}`); process.exitCode = 1; });
}

export { Lexer, Parser, run, checkProgram, runFile, emitCpp };
