import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { armGuard, guardArmed, inAppLeaveHref } from "@/components/forms/unsaved-changes";

const here = new URL("https://garage.test/estimates/new?job=J-1");
const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
const anchor = (href: string, attrs: Record<string, string> = {}) => ({
  href: new URL(href, here).href,
  target: attrs.target ?? "",
  hasAttribute: (name: string) => name in attrs,
});

describe("inAppLeaveHref", () => {
  it("returns the in-app destination of a plain click", () => {
    expect(inAppLeaveHref(click, anchor("/customers"), here)).toBe("/customers");
    expect(inAppLeaveHref(click, anchor("/estimates/new?job=J-2#lines"), here)).toBe("/estimates/new?job=J-2#lines");
    expect(inAppLeaveHref(click, anchor("/estimates"), here)).toBe("/estimates");
  });

  it("ignores modified, non-primary and already handled clicks", () => {
    for (const mod of ["metaKey", "ctrlKey", "shiftKey", "altKey"] as const) {
      expect(inAppLeaveHref({ ...click, [mod]: true }, anchor("/customers"), here)).toBeNull();
    }
    expect(inAppLeaveHref({ ...click, button: 1 }, anchor("/customers"), here)).toBeNull();
    expect(inAppLeaveHref({ ...click, defaultPrevented: true }, anchor("/customers"), here)).toBeNull();
  });

  it("ignores new tabs, downloads and opted-out links", () => {
    expect(inAppLeaveHref(click, anchor("/customers", { target: "_blank" }), here)).toBeNull();
    expect(inAppLeaveHref(click, anchor("/customers", { target: "_self" }), here)).toBe("/customers");
    expect(inAppLeaveHref(click, anchor("/invoices/1/print", { download: "" }), here)).toBeNull();
    expect(inAppLeaveHref(click, anchor("/customers", { "data-unsaved-ignore": "" }), here)).toBeNull();
  });

  it("leaves other origins and schemes to beforeunload", () => {
    expect(inAppLeaveHref(click, anchor("https://example.com/"), here)).toBeNull();
    expect(inAppLeaveHref(click, anchor("mailto:service@garage.test"), here)).toBeNull();
    expect(inAppLeaveHref(click, anchor("tel:+919829012345"), here)).toBeNull();
  });

  it("ignores hash-only jumps and links to the current page", () => {
    expect(inAppLeaveHref(click, anchor("#parts"), here)).toBeNull();
    expect(inAppLeaveHref(click, anchor("/estimates/new?job=J-1#parts"), here)).toBeNull();
    expect(inAppLeaveHref(click, anchor("/estimates/new?job=J-1"), here)).toBeNull();
  });
});

describe("guardArmed", () => {
  it("is armed only while dirty and not saved", () => {
    expect(guardArmed(false, false)).toBe(false);
    expect(guardArmed(true, false)).toBe(true);
    expect(guardArmed(true, true)).toBe(false);
    expect(guardArmed(false, true)).toBe(false);
  });
});

describe("armGuard", () => {
  let win: EventTarget & { location: { href: string }; history: { go: ReturnType<typeof vi.fn> } };
  let router: ReturnType<typeof vi.fn<(e: Event) => void>>;

  beforeEach(() => {
    win = Object.assign(new EventTarget(), { location: { href: here.href }, history: { go: vi.fn() } });
    vi.stubGlobal("window", win);
    router = vi.fn<(e: Event) => void>();
  });
  afterEach(() => {
    win.removeEventListener("popstate", router);
    vi.unstubAllGlobals();
  });

  it("blocks Back, steps forward again and asks; the revert pop is swallowed", () => {
    const ask = vi.fn();
    const disarm = armGuard({ ask });
    win.addEventListener("popstate", router); // the app router listens after the guard

    win.dispatchEvent(new Event("popstate"));
    expect(win.history.go).toHaveBeenCalledWith(1);
    expect(ask).toHaveBeenCalledWith({ kind: "history", delta: -1 });
    expect(router).not.toHaveBeenCalled();

    win.dispatchEvent(new Event("popstate")); // our own history.go(1)
    expect(ask).toHaveBeenCalledTimes(1);
    expect(router).not.toHaveBeenCalled();

    disarm();
    win.dispatchEvent(new Event("popstate"));
    expect(router).toHaveBeenCalledTimes(1);
  });

  it("cancels Back through the Navigation API when it can, without touching history", () => {
    const navigation = Object.assign(new EventTarget(), { currentEntry: { index: 3 } });
    Object.assign(win, { navigation });
    const ask = vi.fn();
    const disarm = armGuard({ ask });
    const back = Object.assign(new Event("navigate", { cancelable: true }), { navigationType: "traverse", destination: { index: 2 } });
    navigation.dispatchEvent(back);
    expect(back.defaultPrevented).toBe(true);
    expect(ask).toHaveBeenCalledWith({ kind: "history", delta: -1 });
    expect(win.history.go).not.toHaveBeenCalled();

    const push = Object.assign(new Event("navigate", { cancelable: true }), { navigationType: "push", destination: { index: 4 } });
    navigation.dispatchEvent(push);
    expect(push.defaultPrevented).toBe(false);
    disarm();
  });

  it("asks only the newest guard", () => {
    const page = vi.fn();
    const sheet = vi.fn();
    const disarmPage = armGuard({ ask: page });
    const disarmSheet = armGuard({ ask: sheet });
    win.dispatchEvent(new Event("popstate"));
    win.dispatchEvent(new Event("popstate"));
    expect(sheet).toHaveBeenCalledTimes(1);
    expect(page).not.toHaveBeenCalled();
    disarmSheet();
    disarmPage();
  });

  it("prompts on unload only while armed", () => {
    const disarm = armGuard({ ask: vi.fn() });
    const armed = new Event("beforeunload", { cancelable: true });
    win.dispatchEvent(armed);
    expect(armed.defaultPrevented).toBe(true);
    disarm();
    const clean = new Event("beforeunload", { cancelable: true });
    win.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
  });
});
