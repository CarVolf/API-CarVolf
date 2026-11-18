"use client";

import Link from "next/link";
import { AlertTriangle, Bell, CheckCheck } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BusinessAlert } from "./alerts";
import type { FeedItem } from "./queries";
import { severityTag } from "@/config/status";

/*
 * Bell popover bodies: the person's activity feed and the live business alerts.
 * Lists are plain links and buttons (Tab reaches each); Up/Down arrows also move between rows.
 */

/** Up/Down/Home/End between the rows of one list. */
export function onListKeyDown(e: React.KeyboardEvent<HTMLElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-feed-row]"));
  if (rows.length === 0) return;
  e.preventDefault();
  const at = rows.indexOf(document.activeElement as HTMLElement);
  const next =
    e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : e.key === "ArrowDown" ? Math.min(at + 1, rows.length - 1) : Math.max(at - 1, 0);
  rows[next]?.focus();
}

export function FeedSkeleton() {
  return (
    <div className="flex flex-col gap-3 px-4 py-4" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function FeedError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      <p className="txt-compact-small text-ui-fg-subtle">Couldn&apos;t load notifications. Check your connection.</p>
      <Button variant="secondary" size="small" onClick={onRetry}>
        Try Again
      </Button>
    </div>
  );
}

export function ActivityList({ items, now, onOpen }: { items: FeedItem[]; now: Date; onOpen: (item: FeedItem) => void }) {
  if (items.length === 0) {
    return <EmptyState size="compact" icon={Bell} title="No notifications yet" description="Check-ins, QC, invoices, payments and stock alerts for your screens appear here." />;
  }
  return (
    <ul className="flex flex-col" aria-label="Activity" onKeyDown={onListKeyDown}>
      {items.map((item) => {
        const content = (
          <>
            <span
              aria-hidden
              className={cn("mt-1.5 size-2 shrink-0 rounded-full", item.read ? "bg-transparent" : "bg-ui-bg-interactive")}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={cn("txt-compact-small", item.read ? "text-ui-fg-subtle" : "txt-compact-small-plus text-ui-fg-base")}>
                {item.severity !== "info" && <span className="sr-only">{severityTag[item.severity].label}: </span>}
                {item.title}
              </span>
              {item.body && <span className="truncate txt-compact-xsmall text-ui-fg-subtle">{item.body}</span>}
              <span className="txt-compact-xsmall text-ui-fg-muted">
                <time dateTime={item.createdAt}>{formatAgo(item.createdAt, now)}</time>
                {!item.read && <span className="sr-only">, unread</span>}
              </span>
            </span>
            {item.severity !== "info" && (
              <AlertTriangle
                aria-hidden
                className={cn("mt-0.5 size-4 shrink-0", item.severity === "critical" ? "text-ui-tag-red-icon" : "text-ui-tag-orange-icon")}
              />
            )}
          </>
        );
        const row = "flex w-full gap-3 px-4 py-3 text-left hover:bg-ui-bg-base-hover focus-visible:bg-ui-bg-base-hover focus-visible:-outline-offset-2";
        return (
          <li key={item.id} className="hairline-b border-ui-border-base last:border-b-0">
            {item.href ? (
              <Link href={item.href} data-feed-row className={row} onClick={() => onOpen(item)}>
                {content}
              </Link>
            ) : (
              <button type="button" data-feed-row className={row} onClick={() => onOpen(item)}>
                {content}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function AlertsList({ alerts, onNavigate }: { alerts: BusinessAlert[]; onNavigate: () => void }) {
  if (alerts.length === 0) {
    return <EmptyState size="compact" icon={CheckCheck} title="Nothing needs attention at this branch" description="Low stock, overdue invoices, parts waits and plan limits show here." />;
  }
  return (
    <ul className="flex flex-col" aria-label="Alerts" onKeyDown={onListKeyDown}>
      {alerts.map((a) => {
        const tag = severityTag[a.severity];
        return (
          <li key={a.key} className="flex flex-col gap-2 hairline-b border-ui-border-base px-4 py-3 last:border-b-0">
            <div className="flex items-start justify-between gap-3">
              <Link
                href={a.href}
                data-feed-row
                onClick={onNavigate}
                className="rounded-inner txt-compact-small-plus text-ui-fg-base hover:underline"
              >
                {a.title}
              </Link>
              <Badge color={tag.color}>{tag.label}</Badge>
            </div>
            <p className="txt-compact-xsmall text-ui-fg-subtle">{a.body}</p>
            {a.items.length > 0 && (
              <ul className="flex flex-col gap-1">
                {a.items.map((i) => (
                  <li key={i.id} className="flex min-w-0 items-baseline gap-2 txt-compact-xsmall">
                    <Link
                      href={i.href}
                      data-feed-row
                      onClick={onNavigate}
                      className="shrink-0 rounded-inner text-ui-fg-interactive hover:underline"
                    >
                      {i.label}
                    </Link>
                    <span className="truncate text-ui-fg-subtle">{i.detail}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
