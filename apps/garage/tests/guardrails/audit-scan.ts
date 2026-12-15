import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { CORE_ROOT, relPath } from "./files";
import ts from "typescript";

/**
 * Static audit-coverage check. For each exported function in a `"use server"` file, follow the
 * calls it makes (same file and imported `@/…` or relative modules, a few levels deep) and
 * record whether it can reach a Drizzle write on a schema table (`.insert/.update/.delete(t)`)
 * and whether it can reach `logActivity` / `logPlatformActivity`.
 *
 * It is deliberately coarse: "can reach a write" and "can reach the audit log" are checked
 * on the call graph, not per code path. It catches the common gap, a new action whose service
 * writes rows and never logs, and leaves path-by-path review to people.
 */

export type ActionAudit = { file: string; name: string; writes: string[]; audited: boolean };

const AUDIT_SINKS = new Set(["logActivity", "logPlatformActivity"]);
const WRITE_OPS = new Set(["insert", "update", "delete"]);
const MAX_DEPTH = 6;
const DB_HANDLES = new Set(["db", "tx", "conn", "trx"]);

type Fn = { file: string; name: string; node: ts.Node };

class Project {
  private files = new Map<string, ts.SourceFile>();
  constructor(private root: string) {}

  source(file: string): ts.SourceFile | null {
    if (this.files.has(file)) return this.files.get(file)!;
    if (!existsSync(file)) return null;
    const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    this.files.set(file, sf);
    return sf;
  }

  resolveModule(from: string, spec: string): string | null {
    let base: string;
    if (spec.startsWith("@/")) base = path.join(this.root, "src", spec.slice(2));
    else if (spec.startsWith("@bms-carvolf/core/")) base = path.join(CORE_ROOT, "src", spec.slice("@bms-carvolf/core/".length));
    else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
    else return null;
    for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) if (existsSync(c) && c.match(/\.tsx?$/)) return c;
    return null;
  }

  imports(sf: ts.SourceFile): Map<string, { file: string; name: string } | { schema: true }> {
    const out = new Map<string, { file: string; name: string } | { schema: true }>();
    for (const st of sf.statements) {
      if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !st.importClause?.namedBindings) continue;
      const spec = st.moduleSpecifier.text;
      const isSchema = /\/db\/schema(\/index)?$/.test(spec) || spec === "@bms-carvolf/database/schema";
      const nb = st.importClause.namedBindings;
      if (!ts.isNamedImports(nb)) continue;
      const file = isSchema ? null : this.resolveModule(sf.fileName, spec);
      for (const el of nb.elements) {
        if (isSchema) out.set(el.name.text, { schema: true });
        else if (file) out.set(el.name.text, { file, name: (el.propertyName ?? el.name).text });
      }
    }
    return out;
  }

  /** A top-level function (declaration or const arrow) by name, following `export { x } from`. */
  findFunction(file: string, name: string, hops = 0): Fn | null {
    const sf = this.source(file);
    if (!sf || hops > 3) return null;
    for (const st of sf.statements) {
      if (ts.isFunctionDeclaration(st) && st.name?.text === name && st.body) return { file, name, node: st };
      if (ts.isVariableStatement(st)) {
        for (const d of st.declarationList.declarations) {
          if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
            return { file, name, node: d.initializer };
          }
        }
      }
      if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) && st.exportClause && ts.isNamedExports(st.exportClause)) {
        const el = st.exportClause.elements.find((e) => e.name.text === name);
        const target = el && this.resolveModule(file, st.moduleSpecifier.text);
        if (el && target) return this.findFunction(target, (el.propertyName ?? el.name).text, hops + 1);
      }
    }
    // Imported then re-exported: import { x } from "./y"; export { x };
    const imp = this.imports(sf).get(name);
    if (imp && "file" in imp) return this.findFunction(imp.file, imp.name, hops + 1);
    return null;
  }
}

export function auditServerActions(root: string, actionFiles: string[]): ActionAudit[] {
  const project = new Project(root);
  const memo = new Map<string, { writes: Set<string>; audited: boolean }>();

  function analyse(fn: Fn, depth: number, stack: Set<string>): { writes: Set<string>; audited: boolean } {
    const key = `${fn.file}#${fn.name}`;
    if (memo.has(key)) return memo.get(key)!;
    const result = { writes: new Set<string>(), audited: false };
    if (stack.has(key) || depth > MAX_DEPTH) return result;
    stack.add(key);
    const sf = project.source(fn.file)!;
    const imports = project.imports(sf);
    const visit = (n: ts.Node) => {
      if (ts.isCallExpression(n)) {
        const callee = n.expression;
        if (ts.isPropertyAccessExpression(callee) && WRITE_OPS.has(callee.name.text) && n.arguments.length === 1) {
          const arg = n.arguments[0]!;
          const imp = ts.isIdentifier(arg) ? imports.get(arg.text) : undefined;
          // A schema table, or any table handed to a database handle (generic helpers take `opts.table`).
          const onDb = ts.isIdentifier(callee.expression) && DB_HANDLES.has(callee.expression.text);
          if ((imp && "schema" in imp) || onDb) result.writes.add(`${callee.name.text}(${arg.getText(sf)})`);
        }
        if (ts.isIdentifier(callee)) {
          if (AUDIT_SINKS.has(callee.text)) result.audited = true;
          else {
            const imp = imports.get(callee.text);
            const target = imp && "file" in imp ? project.findFunction(imp.file, imp.name) : project.findFunction(fn.file, callee.text);
            if (target) {
              const sub = analyse(target, depth + 1, stack);
              sub.writes.forEach((w) => result.writes.add(w));
              result.audited ||= sub.audited;
            }
          }
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(fn.node);
    stack.delete(key);
    memo.set(key, result);
    return result;
  }

  const out: ActionAudit[] = [];
  for (const file of actionFiles) {
    const sf = project.source(file);
    if (!sf) continue;
    for (const st of sf.statements) {
      const exported = ts.canHaveModifiers(st) && ts.getModifiers(st)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (!exported) continue;
      const names: string[] = [];
      if (ts.isFunctionDeclaration(st) && st.name) names.push(st.name.text);
      if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) names.push(d.name.text);
      for (const name of names) {
        const fn = project.findFunction(file, name);
        if (!fn) continue;
        const r = analyse(fn, 0, new Set());
        out.push({ file: relPath(file), name, writes: [...r.writes].sort(), audited: r.audited });
      }
    }
  }
  return out;
}
