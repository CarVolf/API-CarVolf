import { describe, expect, it } from "vitest";
import { appSurface, GARAGE_ONLY, NO_GARAGE_ACCESS, routeFor, signInRefusal } from "@bms-carvolf/authorization/surface";

describe("app surface", () => {
  it("reads APP_SURFACE, defaulting to both apps on one server", () => {
    expect(appSurface({ APP_SURFACE: "console" })).toBe("console");
    expect(appSurface({ APP_SURFACE: " garage " })).toBe("garage");
    expect(appSurface({})).toBe("all");
    expect(appSurface({ APP_SURFACE: "admin" })).toBe("all");
  });

  it("garage app: no console pages; everything else passes to the sign-in check", () => {
    expect(routeFor("garage", "/admin", false)).toEqual({ kind: "not-found" });
    expect(routeFor("garage", "/admin/garages/123", true)).toEqual({ kind: "not-found" });
    expect(routeFor("garage", "/administration", false)).toEqual({ kind: "pass" });
    expect(routeFor("garage", "/invoices", false)).toEqual({ kind: "pass" });
  });

  it("console: opens on /admin; garage pages only in support mode", () => {
    expect(routeFor("console", "/", false)).toEqual({ kind: "redirect", to: "/admin" });
    expect(routeFor("console", "/", true)).toEqual({ kind: "pass" });
    expect(routeFor("console", "/admin/users", false)).toEqual({ kind: "pass" });
    expect(routeFor("console", "/login", false)).toEqual({ kind: "pass" });
    expect(routeFor("console", "/set-password", false)).toEqual({ kind: "pass" });
    expect(routeFor("console", "/invoices", false)).toEqual({ kind: "redirect", to: "/admin" });
    expect(routeFor("console", "/invoices", true)).toEqual({ kind: "pass" });
  });

  it("all: both apps, as before", () => {
    expect(routeFor("all", "/admin", false)).toEqual({ kind: "pass" });
    expect(routeFor("all", "/invoices", false)).toEqual({ kind: "pass" });
  });

  const access = (consoleAdmin: "active" | "invited" | "disabled" | null, garageStaff: boolean) => ({ consoleAdmin, garageStaff });

  it("garage sign-in needs an active staff record, whatever the console record says", () => {
    expect(signInRefusal("garage", access(null, true))).toBeNull();
    expect(signInRefusal("garage", access("active", true))).toBeNull();
    expect(signInRefusal("garage", access(null, false))).toBe(NO_GARAGE_ACCESS);
    // A console admin gets no garage access from that alone, and the refusal doesn't say they're an admin.
    expect(signInRefusal("garage", access("active", false))).toBe(NO_GARAGE_ACCESS);
  });

  it("console sign-in needs an active console admin record, whatever the garage record says", () => {
    expect(signInRefusal("console", access("active", false))).toBeNull();
    expect(signInRefusal("console", access("active", true))).toBeNull();
    expect(signInRefusal("console", access("invited", true))).toBe(GARAGE_ONLY);
    expect(signInRefusal("console", access("disabled", true))).toBe(GARAGE_ONLY);
    // A Garage Admin gets no console access from that alone.
    expect(signInRefusal("console", access(null, true))).toBe(GARAGE_ONLY);
    expect(signInRefusal("all", access(null, false))).toBeNull();
  });
});
