/**
 * Shared plumbing behind `useUnsavedChanges`: which link clicks count as leaving the page, and
 * one set of window listeners (click, popstate, beforeunload) shared by every mounted guard.
 * Only the most recently armed guard answers, so a dirty sheet over a dirty page asks once.
 *
 * Kept free of React so the decisions can be unit-tested in plain Node.
 */

/** Where an intercepted navigation was going, so the guard can resume it after "Discard Changes". */
export type PendingLeave = { kind: "link"; href: string } | { kind: "history"; delta: number };

type ClickLike = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
};

type AnchorLike = {
  href: string;
  target: string;
  hasAttribute(name: string): boolean;
};

/**
 * The in-app destination of a link click (path, query and hash), or null when the click
 * doesn't leave this page inside the app: modified or non-primary clicks, new tabs/windows,
 * downloads, other origins and non-http schemes (beforeunload covers those), hash-only jumps
 * and links to the current URL.
 */
export function inAppLeaveHref(click: ClickLike, anchor: AnchorLike, current: URL): string | null {
  if (click.defaultPrevented || click.button !== 0) return null;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null;
  if (anchor.target && anchor.target !== "_self") return null;
  if (anchor.hasAttribute("download") || anchor.hasAttribute("data-unsaved-ignore")) return null;
  let url: URL;
  try {
    url = new URL(anchor.href, current);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.origin !== current.origin) return null;
  if (url.pathname === current.pathname && url.search === current.search) return null;
  return url.pathname + url.search + url.hash;
}

/** Whether a form's guard is armed: dirty, and not already saved (or being saved). */
export function guardArmed(dirty: boolean, saved: boolean): boolean {
  return dirty && !saved;
}

// --- Shared window listeners -------------------------------------------------------------

type Guard = { ask: (leave: PendingLeave) => void };

const guards: Guard[] = [];
/** Steps of the traversal the browser is about to make (Navigation API), if known. */
let traverseDelta: number | null = null;
/** Pops caused by our own history.go(): the revert after a blocked Back, or the resumed one. */
let ignorePops = 0;
let detach: (() => void) | null = null;

type NavigateEventLike = Event & { navigationType?: string; destination?: { index: number } };
type NavigationLike = EventTarget & { currentEntry?: { index: number } | null };

function navigation(): NavigationLike | undefined {
  return (window as unknown as { navigation?: NavigationLike }).navigation;
}

function onNavigate(e: Event) {
  const ev = e as NavigateEventLike;
  const from = navigation()?.currentEntry?.index;
  traverseDelta = ev.navigationType === "traverse" && ev.destination && from != null && from >= 0 ? ev.destination.index - from : null;
  const top = guards.at(-1);
  if (!top || traverseDelta == null || traverseDelta === 0 || !ev.cancelable) return;
  // Navigation API (Chromium, Safari 26+): cancel Back/Forward before the URL changes. Browsers
  // without it, or traversals it can't cancel, fall through to the popstate revert below.
  const delta = traverseDelta;
  traverseDelta = null;
  ev.preventDefault();
  top.ask({ kind: "history", delta });
}

function onClick(e: MouseEvent) {
  const top = guards.at(-1);
  if (!top || !(e.target instanceof Element)) return;
  const anchor = e.target.closest("a[href]");
  if (!(anchor instanceof HTMLAnchorElement)) return;
  const href = inAppLeaveHref(e, anchor, new URL(window.location.href));
  if (!href) return;
  // Capture phase on window: runs before React's root listener, so next/link never sees it.
  e.preventDefault();
  e.stopPropagation();
  top.ask({ kind: "link", href });
}

function onPopState(e: PopStateEvent) {
  const delta = traverseDelta ?? -1;
  traverseDelta = null;
  if (ignorePops > 0) {
    ignorePops--;
    // The revert of a blocked step: the router never left this page, so it has nothing to do.
    if (guards.length) e.stopImmediatePropagation();
    else if (ignorePops === 0) release();
    return;
  }
  const top = guards.at(-1);
  if (!top || delta === 0) return;
  // Capture listener on window runs before the app router's own popstate listener.
  e.stopImmediatePropagation();
  ignorePops++;
  window.history.go(-delta);
  top.ask({ kind: "history", delta });
}

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (guards.length) e.preventDefault();
}

function attach() {
  window.addEventListener("click", onClick, true);
  window.addEventListener("popstate", onPopState, true);
  window.addEventListener("beforeunload", onBeforeUnload);
  navigation()?.addEventListener("navigate", onNavigate);
  return () => {
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("popstate", onPopState, true);
    window.removeEventListener("beforeunload", onBeforeUnload);
    navigation()?.removeEventListener("navigate", onNavigate);
  };
}

/** Arm a guard; returns the disarm function. The newest armed guard handles interceptions. */
export function armGuard(guard: Guard): () => void {
  guards.push(guard);
  if (!detach) detach = attach();
  return () => {
    const i = guards.indexOf(guard);
    if (i >= 0) guards.splice(i, 1);
    // Keep the popstate listener while one of our own history steps is still in flight.
    if (!guards.length && ignorePops === 0) release();
  };
}

function release() {
  detach?.();
  detach = null;
}

/** Resume a blocked Back/Forward once the guard has been disarmed. */
export function resumeHistory(delta: number) {
  window.history.go(delta);
}
