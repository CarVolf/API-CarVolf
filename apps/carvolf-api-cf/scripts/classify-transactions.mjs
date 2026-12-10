#!/usr/bin/env node
/*
 * Lists every db.transaction() in packages/core and sorts it into the D1 port buckets of
 * docs/architecture/d1-port-plan.md (§4). Uses the TypeScript parser: each transaction callback's
 * calls are followed through packages/core by function name, transitively. Functions with the same
 * name merge, and calls through objects (a.b()) aren't followed, so a row is a starting point for
 * review, not a verdict.
 *
 *   node scripts/classify-transactions.mjs            markdown table
 *   node scripts/classify-transactions.mjs --summary  counts as JSON
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/core/src");
const walk = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = path.join(d, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") || p.endsWith(".tsx") ? [p] : [];
  });

/** Direct markers in a function's own text. */
const MARKERS = {
  stock: /\blockLevel\(/,
  numbering: /\bnextSequenceValue\(/,
  "advisory lock": /pg_advisory_xact_lock/,
  "row lock": /\.for\(\s*["']update["']|\bfor update\b/i,
  snapshot: /repeatable read/,
};
const WRITE = /\.(insert|update|delete)\(/g;
const READ = /\.(select|selectDistinct)\(|\.query\.\w+\.find/g;

const sources = walk(root).map((file) => ({ file, sf: ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true) }));

/** Bare function names called inside a node (foo(...), not a.foo(...)). */
function callees(node) {
  const out = new Set();
  const visit = (n) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) out.add(n.expression.text);
    ts.forEachChild(n, visit);
  };
  visit(node);
  return out;
}

/** name → { text, calls } for every named function and function-valued const in core. */
const fns = new Map();
const addFn = (name, body) => {
  const prev = fns.get(name) ?? { text: "", calls: new Set() };
  prev.text += body.getText();
  for (const c of callees(body)) prev.calls.add(c);
  fns.set(name, prev);
};
for (const { sf } of sources) {
  const visit = (n) => {
    if (ts.isFunctionDeclaration(n) && n.name && n.body) addFn(n.name.text, n.body);
    else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer)))
      addFn(n.name.text, n.initializer.body);
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

const memo = new Map();
function reach(name, stack = new Set()) {
  if (memo.has(name)) return memo.get(name);
  const fn = fns.get(name);
  if (!fn || stack.has(name)) return new Set();
  stack.add(name);
  const out = new Set(Object.entries(MARKERS).filter(([, re]) => re.test(fn.text)).map(([k]) => k));
  for (const c of fn.calls) if (c !== name) for (const t of reach(c, stack)) out.add(t);
  stack.delete(name);
  memo.set(name, out);
  return out;
}

const NOT_DELEGATION = new Set(["logActivity", "notify", "recordSecurityEvent", "and", "eq", "sql", "inArray", "isNull", "or", "not", "desc", "asc", "count", "max", "min", "sum"]);

const rows = [];
for (const { file, sf } of sources) {
  const visit = (n) => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "transaction" && n.arguments[0]) {
      const cb = n.arguments[0];
      const text = cb.getText();
      const traits = new Set(Object.entries(MARKERS).filter(([, re]) => re.test(n.getText())).map(([k]) => k));
      const calls = callees(cb);
      for (const c of calls) for (const t of reach(c)) traits.add(t);
      const delegated = [...calls].filter((c) => fns.has(c) && !NOT_DELEGATION.has(c));
      const writes = [...text.matchAll(WRITE)].map((m) => m.index);
      const reads = [...text.matchAll(READ)].map((m) => m.index);
      const readAfterWrite = writes.length > 0 && reads.some((r) => r > Math.min(...writes));
      // The enclosing named function; else the outermost const it sits in.
      let fnName = "?";
      for (let p = n.parent; p; p = p.parent) {
        if (ts.isFunctionDeclaration(p) && p.name) { fnName = p.name.text; break; }
        if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) fnName = p.name.text;
      }
      const hard = ["stock", "numbering", "advisory lock", "row lock", "snapshot"].filter((t) => traits.has(t));
      const bucket = hard.length ? "C" : readAfterWrite || delegated.length ? "B" : reads.length ? "A2" : "A1";
      const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
      rows.push({ file: path.relative(root, file), line, fn: fnName, bucket, notes: [...hard, delegated.length ? `via ${delegated.slice(0, 3).join(", ")}` : ""].filter(Boolean).join("; ") });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

const tally = (key) => rows.reduce((m, r) => ((m[r[key]] = (m[r[key]] ?? 0) + 1), m), {});
const traitCount = (t) => rows.filter((r) => r.notes.includes(t)).length;
const summary = {
  total: rows.length,
  buckets: tally("bucket"),
  traits: Object.fromEntries(["stock", "numbering", "advisory lock", "row lock", "snapshot"].map((t) => [t, traitCount(t)])),
};
if (process.argv.includes("--summary")) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log("| Bucket | Where | Function | Reaches |\n|---|---|---|---|");
  for (const r of rows.sort((a, b) => a.bucket.localeCompare(b.bucket) || a.file.localeCompare(b.file) || a.line - b.line))
    console.log(`| ${r.bucket} | \`${r.file}:${r.line}\` | \`${r.fn}\` | ${r.notes} |`);
}
