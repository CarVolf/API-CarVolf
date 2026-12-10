import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("database connection SSL", () => {
  it("states verify-full where the URL asks for require, prefer or verify-ca", async () => {
    const { strictSsl } = await import("@bms-carvolf/core/server/db");
    expect(strictSsl("postgres://u:p@host/db?sslmode=require")).toBe("postgres://u:p@host/db?sslmode=verify-full");
    expect(strictSsl("postgres://u:p@host/db?sslmode=require&channel_binding=require")).toBe("postgres://u:p@host/db?sslmode=verify-full&channel_binding=require");
    expect(strictSsl("postgres://u:p@host/db?channel_binding=require&sslmode=prefer")).toBe("postgres://u:p@host/db?channel_binding=require&sslmode=verify-full");
  });

  it("leaves local URLs without sslmode alone", async () => {
    const { strictSsl } = await import("@bms-carvolf/core/server/db");
    expect(strictSsl("postgres://postgres:postgres@127.0.0.1:6006/postgres")).toBe("postgres://postgres:postgres@127.0.0.1:6006/postgres");
  });
});
