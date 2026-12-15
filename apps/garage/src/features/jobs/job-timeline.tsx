import { formatDateTime } from "@bms-carvolf/utils/format";
import type { JobEventRow } from "@bms-carvolf/core/features/jobs/queries";

/** The visit timeline (job_event), newest first. */
export function JobTimeline({ events }: { events: JobEventRow[] }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">Nothing yet.</p>;
  return (
    <ol className="flex flex-col gap-3">
      {events.map((e) => (
        <li key={e.id} className="relative pl-4 text-sm before:absolute before:top-1.5 before:left-0 before:size-1.5 before:rounded-md before:bg-muted-foreground">
          <p className="text-foreground">{e.message ?? e.type}</p>
          <p className="text-xs text-muted-foreground">
            {[e.actor, formatDateTime(e.at)].filter(Boolean).join(" · ")}
          </p>
        </li>
      ))}
    </ol>
  );
}
