import { readdirSync, statSync } from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../..");

/** Application source files the guardrails scan (schema definitions and seed scripts excluded). */
export function sourceFiles(dir = path.join(ROOT, "src")): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      // The schema itself defines tables; seed scripts run outside any tenant.
      if (full.endsWith(path.join("server", "db", "schema")) || full.endsWith(path.join("server", "db", "seed"))) continue;
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts")) out.push(full);
  }
  return out;
}
