import ts from "typescript";

/**
 * Static tenant-scope check for Drizzle queries.
 *
 * For every `.from(T)`, `.update(T)` and `.delete(T)` whose T is a schema table with a
 * `garageId` column, the statement passes when one of these holds:
 *   1. its where/join conditions reference `T.garageId`, or call `inGarage(T, …)` /
 *      `liveInGarage(T, …)`;
 *   2. it joins T to another table in the same statement whose `garageId` is filtered and the
 *      join condition mentions T (a child keyed by a filtered parent);
 *   3. it carries a `tenant-scope: <reason>` comment on the statement, on the enclosing
 *      function, or (for files that are cross-tenant by design, like the platform console) a
 *      `tenant-scope-file: <reason>` comment near the top of the file.
 *
 * Conditions built in a variable (`const where = and(eq(t.garageId, g), …)`, `conds.push(…)`)
 * or in a local helper function are followed one level deep.
 */

export type TenantFinding = { file: string; line: number; op: "from" | "update" | "delete"; table: string; snippet: string };

const OPS = new Set(["from", "update", "delete"]);
const JOINS = new Set(["innerJoin", "leftJoin", "rightJoin", "fullJoin", "crossJoin", "innerJoinLateral", "leftJoinLateral"]);
const SCHEMA_MODULES = new Set(["@bms-carvolf/database/schema"]);
const REASON = /tenant-scope:\s*\S/;
const FILE_REASON = /tenant-scope-file:\s*\S/;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function schemaBindings(sf: ts.SourceFile, garageTables: Set<string>) {
  /** local identifier → schema export name */
  const named = new Map<string, string>();
  const namespaces = new Set<string>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const mod = st.moduleSpecifier.text;
    const isSchema = SCHEMA_MODULES.has(mod) || /\/db\/schema(\/index)?$/.test(mod) || mod === "./schema";
    if (!isSchema || !st.importClause?.namedBindings) continue;
    const nb = st.importClause.namedBindings;
    if (ts.isNamespaceImport(nb)) namespaces.add(nb.name.text);
    else for (const el of nb.elements) named.set(el.name.text, (el.propertyName ?? el.name).text);
  }
  // Drizzle aliases: const reviewer = alias(user, "reviewer")
  const visit = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && ts.isCallExpression(n.initializer)) {
      const c = n.initializer;
      if (ts.isIdentifier(c.expression) && c.expression.text === "alias" && c.arguments[0] && ts.isIdentifier(c.arguments[0])) {
        const base = named.get(c.arguments[0].text);
        if (base) named.set(n.name.text, base);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  const resolve = (e: ts.Expression): string | null => {
    if (ts.isIdentifier(e)) {
      const t = named.get(e.text);
      return t && garageTables.has(t) ? t : null;
    }
    if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && namespaces.has(e.expression.text)) {
      return garageTables.has(e.name.text) ? e.name.text : null;
    }
    return null;
  };
  return { resolve };
}

function enclosingStatement(n: ts.Node): ts.Node {
  let cur: ts.Node = n;
  while (cur.parent && !ts.isSourceFile(cur.parent) && !ts.isBlock(cur.parent) && !ts.isModuleBlock(cur.parent) && !ts.isCaseClause(cur.parent)) cur = cur.parent;
  return cur;
}

function enclosingFunctions(n: ts.Node): ts.Node[] {
  const out: ts.Node[] = [];
  let cur: ts.Node | undefined = n.parent;
  while (cur) {
    if (ts.isFunctionDeclaration(cur) || ts.isMethodDeclaration(cur)) out.push(cur);
    else if (ts.isArrowFunction(cur) || ts.isFunctionExpression(cur)) out.push(enclosingStatement(cur));
    cur = cur.parent;
  }
  return out;
}

function leadingCommentText(sf: ts.SourceFile, node: ts.Node): string {
  const ranges = ts.getLeadingCommentRanges(sf.text, node.getFullStart()) ?? [];
  return ranges.map((r) => sf.text.slice(r.pos, r.end)).join("\n");
}

type Chain = { root: ts.Node; conditions: ts.Node[]; joinOn: ts.Node[]; joined: string[] };

/** Climb a method chain from `node`: db.select().from(t).innerJoin(...).where(...).orderBy(...) */
function climb(sf: ts.SourceFile, node: ts.Node, into: Chain = { root: node, conditions: [], joinOn: [], joined: [] }): Chain {
  let root: ts.Node = node;
  while (root.parent) {
    const p = root.parent;
    if (ts.isPropertyAccessExpression(p) && p.expression === root) {
      root = p;
      continue;
    }
    if (ts.isCallExpression(p) && p.expression === root) {
      const name = ts.isPropertyAccessExpression(root) ? root.name.text : "";
      if (name === "where" || name === "having") into.conditions.push(...p.arguments);
      if (JOINS.has(name)) {
        if (p.arguments[0]) into.joined.push(p.arguments[0].getText(sf));
        if (p.arguments[1]) {
          into.conditions.push(p.arguments[1]);
          into.joinOn.push(p.arguments[1]);
        }
      }
      root = p;
      continue;
    }
    if (ts.isParenthesizedExpression(p) || ts.isAwaitExpression(p) || ts.isAsExpression(p) || ts.isNonNullExpression(p)) {
      root = p;
      continue;
    }
    break;
  }
  into.root = root;
  return into;
}

/** The name a query builder is held under: `const base = () => db…`, `function rows() { return db… }`. */
function holderName(node: ts.Node): string | null {
  let cur = node;
  for (let i = 0; i < 4 && cur.parent; i++) {
    const p = cur.parent;
    if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text;
    if (ts.isReturnStatement(p) || ts.isArrowFunction(p) || ts.isBlock(p) || ts.isParenthesizedExpression(p)) {
      cur = p;
      continue;
    }
    if (ts.isFunctionDeclaration(p) && p.name) return p.name.text;
    break;
  }
  return null;
}

function allNodes(sf: ts.SourceFile): ts.Node[] {
  const out: ts.Node[] = [];
  const walk = (n: ts.Node) => {
    out.push(n);
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return out;
}

/**
 * Text of everything the conditions depend on: variable initialisers, `push`es and
 * re-assignments, local helper bodies, and arguments passed for a `where` parameter.
 */
function expandConditions(sf: ts.SourceFile, nodes: ts.Node[], all: ts.Node[]): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  let frontier = nodes;
  for (let depth = 0; depth < 3 && frontier.length; depth++) {
    const names = new Set<string>();
    const collect = (n: ts.Node) => {
      if (ts.isIdentifier(n) && !seen.has(n.text)) names.add(n.text);
      ts.forEachChild(n, collect);
    };
    frontier.forEach(collect);
    names.forEach((n) => seen.add(n));
    const next: ts.Node[] = [];
    for (const n of all) {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && names.has(n.name.text) && n.initializer) next.push(n.initializer);
      else if (ts.isFunctionDeclaration(n) && n.name && names.has(n.name.text) && n.body) next.push(n.body);
      else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "push" && ts.isIdentifier(n.expression.expression) && names.has(n.expression.expression.text)) next.push(n);
      else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(n.left) && names.has(n.left.text)) next.push(n.right);
      else if (ts.isParameter(n) && ts.isIdentifier(n.name) && names.has(n.name.text) && n.type && /\bSQL\b/.test(n.type.getText(sf))) {
        // A `where` handed in by the caller: follow the call sites in this file.
        const fn = n.parent;
        const fnName = ts.isFunctionDeclaration(fn) && fn.name ? fn.name.text : null;
        const index = fn.parameters.indexOf(n);
        if (!fnName) continue;
        for (const c of all) if (ts.isCallExpression(c) && ts.isIdentifier(c.expression) && c.expression.text === fnName && c.arguments[index]) next.push(c.arguments[index]!);
      }
    }
    parts.push(...next.map((n) => n.getText(sf)));
    frontier = next;
  }
  return parts.join("\n");
}

export function scanSource(file: string, text: string, garageTables: Set<string>): TenantFinding[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const head = text.slice(0, 2000);
  if (FILE_REASON.test(head)) return [];
  const { resolve } = schemaBindings(sf, garageTables);
  const findings: TenantFinding[] = [];
  const all = allNodes(sf);

  const visit = (n: ts.Node) => {
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      OPS.has(n.expression.name.text) &&
      n.arguments.length === 1
    ) {
      const table = resolve(n.arguments[0]!);
      if (table) check(n, n.expression.name.text as TenantFinding["op"], table, n.arguments[0]!.getText(sf));
    }
    ts.forEachChild(n, visit);
  };

  function check(call: ts.CallExpression, op: TenantFinding["op"], table: string, local: string) {
    const chain = climb(sf, call);
    const root = chain.root;
    // A builder kept in a variable or helper gets its where/joins where it is used.
    const holder = holderName(chain.root);
    if (holder) {
      for (const n of all) {
        if (n === chain.root || !ts.isIdentifier(n) || n.text !== holder) continue;
        const use = ts.isCallExpression(n.parent) && n.parent.expression === n ? n.parent : n;
        if (use.parent && (ts.isPropertyAccessExpression(use.parent) || ts.isCallExpression(use.parent))) climb(sf, use, chain);
      }
    }
    const joined = chain.joined;
    const joinOn = chain.joinOn.map((n) => n.getText(sf));
    const direct = chain.conditions.map((c) => c.getText(sf)).join("\n");
    const cond = `${direct}\n${expandConditions(sf, chain.conditions, all)}`;
    const filters = (name: string) =>
      new RegExp(`\\b${escape(name)}\\.garageId\\b`).test(cond) || new RegExp(`\\b(?:inGarage|liveInGarage)\\(\\s*${escape(name)}\\s*,`).test(cond);

    if (filters(local)) return;
    const filteredJoins = joined.filter(filters);
    if (filteredJoins.length > 0 && joinOn.some((on) => new RegExp(`\\b${escape(local)}\\.`).test(on))) return;

    const stmt = enclosingStatement(call);
    const trailing = (ts.getTrailingCommentRanges(sf.text, stmt.getEnd()) ?? []).map((r) => sf.text.slice(r.pos, r.end)).join("\n");
    const stmtText = `${sf.text.slice(stmt.getFullStart(), Math.max(stmt.getEnd(), root.getEnd()))}\n${trailing}`;
    if (REASON.test(stmtText)) return;
    if (enclosingFunctions(call).some((f) => REASON.test(leadingCommentText(sf, f)))) return;

    const { line } = sf.getLineAndCharacterOfPosition(call.getStart(sf));
    findings.push({ file, line: line + 1, op, table, snippet: root.getText(sf).replace(/\s+/g, " ").slice(0, 160) });
  }

  visit(sf);
  return findings;
}
