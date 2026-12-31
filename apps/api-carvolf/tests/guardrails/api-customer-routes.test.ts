import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CORE_ROOT, ROOT, sourceFiles } from "./files";

/*
 * Customer API (docs/architecture/customer-api-v1.md): every handler under /api/customer/v1 is made by
 * customerRoute or publicCustomerRoute, where the on/off switch, the bearer-only rule, the customer
 * check and the rate limit live. Customers and staff share no handler, and nothing serves the customer
 * Better Auth instance over HTTP. Its own code and phone plugins stay out: they store codes in clear text,
 * and a mobile number never signs anyone in.
 */

const V1 = path.join(ROOT, "src", "app", "api", "customer");
const PUBLIC_ROUTES = new Set(["code", "verify", "google"].map((step) => path.join(V1, "v1", "auth", step, "route.ts")));
const routes = sourceFiles(V1).filter((f) => path.basename(f) === "route.ts");
const rel = (f: string) => path.relative(ROOT, f);

describe("guardrail: /api/customer/v1 routes go through the customer wrapper", () => {
  it("finds the routes", () => expect(routes.length).toBeGreaterThan(10));

  it.each(routes.map((f) => [rel(f), f]))("%s", (_name, file) => {
    const src = readFileSync(file, "utf8");
    const handlers = [...src.matchAll(/export\s+(?:const|(?:async\s+)?function)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b([^\n]*)/g)];
    expect(handlers.length).toBeGreaterThan(0);
    for (const [, method, rest] of handlers) expect(rest, method).toMatch(PUBLIC_ROUTES.has(file) ? /^\s*=\s*publicCustomerRoute\(/ : /^\s*=\s*customerRoute(<[^>]*>)?\(/);
    expect(src, "staff identity in a customer route").not.toMatch(/server\/auth\/(auth|session)"|\b(apiRoute|publicApiRoute|consoleRoute)\b/);
  });

  it("no other route uses the customer wrapper or sign-in", () => {
    const others = sourceFiles(path.join(ROOT, "src")).filter((f) => !f.startsWith(V1));
    expect(others.filter((f) => /customer-handler|server\/customer\//.test(readFileSync(f, "utf8"))).map(rel)).toEqual([]);
  });

  it("the customer Better Auth instance stays private, with no sign-in method of its own", () => {
    const src = readFileSync(path.join(CORE_ROOT, "src", "server", "customer", "auth.ts"), "utf8");
    expect(src).not.toMatch(/export\s+const\s+auth\b|export\s*\{[^}]*\bauth\b/);
    expect(src).toMatch(/plugins: \[provenSessions, bearer\(\{ requireSignature: true \}\)\]/);
    expect(src).not.toMatch(/socialProviders|emailOTP|magicLink|\bphoneNumber\(/);
  });

  it("nothing in the customer sign-in or the customer's account looks anyone up by mobile number", () => {
    const files = [...sourceFiles(path.join(CORE_ROOT, "src", "server", "customer")), ...sourceFiles(path.join(CORE_ROOT, "src", "features", "customer-app"))];
    expect(files.length).toBeGreaterThan(8);
    expect(files.filter((f) => /customerAccount\.phoneNumber|customer\.phone\b/.test(readFileSync(f, "utf8"))).map(rel)).toEqual([]);
  });
});
