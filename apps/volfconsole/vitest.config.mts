import path from "node:path";
import { defineConfig } from "vitest/config";

const alias = {
  "@": path.resolve(import.meta.dirname, "src"),
  // Next's server-only guard throws outside React Server Components; tests run in plain Node.
  "server-only": path.resolve(import.meta.dirname, "tests/server-only-stub.ts"),
};

export default defineConfig({
  resolve: { alias },
  test: {
    environment: "node",
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts", "tests/guardrails/**/*.test.ts"], environment: "node" } },
      {
        resolve: { alias },
        // Integration files share one database; run them one at a time (PGlite's socket
        // multiplexer drops connections under parallel load; real Postgres doesn't mind).
        test: { name: "integration", include: ["tests/integration/**/*.test.ts"], environment: "node", fileParallelism: false },
      },
    ],
  },
});
