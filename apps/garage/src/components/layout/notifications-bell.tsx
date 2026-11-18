"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/features/notifications/actions";
import type { BellFeed, BellSummary } from "@/features/notifications/bell";
import { ActivityList, AlertsList, FeedError, FeedSkeleton } from "@/features/notifications/notification-feed";
import type { FeedItem } from "@/features/notifications/queries";
import { unreadLabel } from "@/features/notifications/rules";

/** Unread count refresh while the tab is visible. Paused when hidden; refreshed on return. */
const POLL_MS = 60_000;

/** Bell reads are plain GETs, so they never queue behind the page's server actions. */
async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store", headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return (await res.json()) as T;
}

/**
 * Header bell: unread badge, then a popover with the person's Activity feed and the live
 * business Alerts. The count is fetched on mount, every minute while the tab is visible and
 * on open; the feed only on open. Reads are GET route handlers; marking read uses server actions.
 */
export function NotificationsBell({ tone = "surface" }: { tone?: "surface" | "sidebar" } = {}) {
  const [unread, setUnread] = useState(0);
  const [announce, setAnnounce] = useState("");
  const [open, setOpen] = useState(false);
  const [feed, setFeed] = useState<BellFeed | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [now, setNow] = useState(() => new Date());
  const lastCount = useRef<number | null>(null);

  const applyCount = useCallback((n: number) => {
    setUnread(n);
    // Announce only increases after the first read, so page loads stay quiet.
    if (lastCount.current !== null && n > lastCount.current) setAnnounce(unreadLabel(n));
    lastCount.current = n;
  }, []);

  const refreshCount = useCallback(async () => {
    try {
      applyCount((await getJson<BellSummary>("/api/notifications")).unread);
    } catch {
      // Keep the last known count; the next tick or opening the bell retries.
    }
  }, [applyCount]);

  const loadFeed = useCallback(async () => {
    setState("loading");
    try {
      const data = await getJson<BellFeed>("/api/notifications/feed");
      setFeed(data);
      setNow(new Date());
      applyCount(data.unread);
      setState("idle");
    } catch {
      setState("error");
    }
  }, [applyCount]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    // First read right after mount (a timer callback, like any later tick).
    const first = setTimeout(refreshCount, 0);
    const start = () => {
      clearInterval(timer);
      timer = setInterval(refreshCount, POLL_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshCount();
        start();
      } else {
        clearInterval(timer);
      }
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshCount]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void loadFeed();
  };

  const openItem = (item: FeedItem) => {
    if (item.href) setOpen(false);
    if (item.read) return;
    // Marking read is safe to show before the server answers; the server count wins after.
    setFeed((f) => f && { ...f, items: f.items.map((i) => (i.id === item.id ? { ...i, read: true } : i)) });
    setUnread((n) => Math.max(n - 1, 0));
    void markNotificationReadAction(item.id)
      .then((r) => r.ok && applyCount(r.data.unread))
      .catch(() => undefined);
  };

  const markAll = async () => {
    const r = await markAllNotificationsReadAction().catch(() => null);
    if (!r?.ok) return;
    setFeed((f) => f && { ...f, unread: 0, items: f.items.map((i) => ({ ...i, read: true })) });
    applyCount(0);
  };

  const badge = unread > 99 ? "99+" : String(unread);
  const alertCount = feed?.alerts.length ?? 0;

  return (
    <>
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger
          render={
            <Button
              variant="transparent"
              size="icon"
              aria-label={unreadLabel(unread)}
              className={tone === "sidebar" ? "relative text-ui-sidebar-icon hover:bg-ui-sidebar-hover hover:text-ui-sidebar-fg-strong" : "relative"}
            />
          }
        >
          <Bell />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-ui-bg-interactive px-1 txt-compact-xsmall-plus text-ui-fg-on-color txt-numeric"
            >
              {badge}
            </span>
          )}
        </PopoverTrigger>
        <PopoverContent align={tone === "sidebar" ? "start" : "end"} className="w-96 max-w-[calc(100vw-2rem)] gap-0 p-0">
          <div className="flex items-center justify-between gap-2 hairline-b border-ui-border-base px-4 py-2">
            <PopoverTitle className="txt-compact-small-plus text-ui-fg-base">Notifications</PopoverTitle>
            <Button variant="transparent" size="small" onClick={markAll} disabled={unread === 0}>
              Mark All Read
            </Button>
          </div>
          <Tabs defaultValue="activity" className="gap-0">
            <div className="px-4 pt-3 pb-2">
              <TabsList className="w-full">
                <TabsTrigger value="activity" className="flex-1">
                  Activity{unread > 0 && <span className="txt-numeric text-ui-fg-subtle"> {badge}</span>}
                </TabsTrigger>
                <TabsTrigger value="alerts" className="flex-1">
                  Alerts{alertCount > 0 && <span className="txt-numeric text-ui-fg-subtle"> {alertCount}</span>}
                </TabsTrigger>
              </TabsList>
            </div>
            <div className="max-h-[min(28rem,70vh)] overflow-y-auto hairline-t border-ui-border-base" aria-busy={state === "loading"}>
              <TabsContent value="activity">
                {state === "error" ? (
                  <FeedError onRetry={loadFeed} />
                ) : !feed ? (
                  <FeedSkeleton />
                ) : (
                  <ActivityList items={feed.items} now={now} onOpen={openItem} />
                )}
              </TabsContent>
              <TabsContent value="alerts">
                {state === "error" ? (
                  <FeedError onRetry={loadFeed} />
                ) : !feed ? (
                  <FeedSkeleton />
                ) : (
                  <AlertsList alerts={feed.alerts} onNavigate={() => setOpen(false)} />
                )}
              </TabsContent>
            </div>
          </Tabs>
        </PopoverContent>
      </Popover>
      <span role="status" aria-live="polite" className="sr-only">
        {announce}
      </span>
    </>
  );
}
