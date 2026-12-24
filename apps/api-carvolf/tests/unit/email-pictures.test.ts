import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { inviteEmail, jobUpdateEmail } from "@bms-carvolf/core/server/email/templates";

/*
 * The picture each email shows. The garage app serves the PNG files from /email, and its own tests
 * check that they exist; here only the address and the width the API writes into the email matter.
 */

beforeEach(() => {
  // Templates build absolute picture URLs from the garage app's address, which reads the env.
  vi.stubEnv("DATABASE_URL", "postgres://localhost:5432/unused");
  vi.stubEnv("BETTER_AUTH_SECRET", "unit-test-secret-unit-test-secret-1234");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const invite = (garageName: string | null) =>
  inviteEmail({ name: "Neha", garageName, roleName: "Service Advisor", url: "https://garage.carvolf.com/set-password", validForMs: 72 * 3_600_000 });

it.each([
  ["estimate-ready job email", "inspected", () => jobUpdateEmail({ name: "Shree Auto Care", iconUrl: null }, { event: "estimate_ready", customerName: "Ritu", vehicle: "Kia Seltos", jobNumber: "JC-2026-0215" })],
  ["console invite", "console", () => invite(null)],
  ["garage invite", "invite", () => invite("Shree Auto Care")],
])("%s shows the %s picture across the full card", (_email, picture, build) => {
  const img = build().html.match(/<img [^>]*\/email\/(?!line-)[^>]*>/)?.[0];
  expect(img).toContain(`/email/${picture}.png"`);
  expect(img).toContain('width="598"');
});
