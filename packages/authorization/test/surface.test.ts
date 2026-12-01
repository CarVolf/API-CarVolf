import { describe, expect, it } from "vitest";
import { appSurface, CONSOLE_ONLY, GARAGE_ONLY, routeFor, signInRefusal } from "@bms-carvolf/authorization/surface";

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

  it("garage sign-in refuses console admins (active or invited), not disabled ones or staff", () => {
    expect(signInRefusal("garage", { status: "active" })).toBe(CONSOLE_ONLY);
    expect(signInRefusal("garage", { status: "invited" })).toBe(CONSOLE_ONLY);
    expect(signInRefusal("garage", { status: "disabled" })).toBeNull();
    expect(signInRefusal("garage", null)).toBeNull();
  });

  it("console sign-in accepts only active console admins", () => {
    expect(signInRefusal("console", { status: "active" })).toBeNull();
    expect(signInRefusal("console", { status: "invited" })).toBe(GARAGE_ONLY);
    expect(signInRefusal("console", { status: "disabled" })).toBe(GARAGE_ONLY);
    expect(signInRefusal("console", null)).toBe(GARAGE_ONLY);
    expect(signInRefusal("all", null)).toBeNull();
  });
});
