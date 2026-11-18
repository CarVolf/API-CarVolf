import { formatDateTime } from "@/lib/format";
import type { JobEventRow } from "./queries";

/** The visit timeline (job_event), newest first. */
export function JobTimeline({ events }: { events: JobEventRow[] }) {
  if (events.length === 0) return <p className="txt-compact-small text-ui-fg-muted">Nothing yet.</p>;
  return (
    <ol className="flex flex-col gap-3">
      {events.map((e) => (
        <li key={e.id} className="relative pl-4 txt-compact-small before:absolute before:top-1.5 before:left-0 before:size-1.5 before:rounded-full before:bg-ui-fg-muted">
          <p className="text-ui-fg-base">{e.message ?? e.type}</p>
          <p className="txt-compact-xsmall text-ui-fg-muted">
            {[e.actor, formatDateTime(e.at)].filter(Boolean).join(" · ")}
          </p>
        </li>
      ))}
    </ol>
  );
}
