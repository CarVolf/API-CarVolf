"use client";

import { Check, Circle, SkipForward, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { updateTask } from "./actions";
import { useSheetAction } from "./sheet-actions";

export type TaskItem = { id: string; title: string; action: string | null; status: "pending" | "in_progress" | "done" | "skipped"; estimatedMinutes: number | null };

/** Tasks with large done toggles (tablet: 48px targets). Skipped tasks don't block Work Complete. */
export function TaskList({ woId, tasks, editable, hint }: { woId: string; tasks: TaskItem[]; editable: boolean; hint?: string | null }) {
  const { pending, run } = useSheetAction();
  if (tasks.length === 0) return <p className="px-4 pb-4 txt-compact-small text-ui-fg-muted">No tasks. Adding a service or labour line adds its task here.</p>;
  return (
    <>
      {hint && <p className="px-4 pb-2 txt-compact-small text-ui-fg-muted">{hint}</p>}
      <ul className="flex flex-col">
        {tasks.map((t) => {
          const done = t.status === "done";
          const skipped = t.status === "skipped";
          return (
            <li key={t.id} className="flex items-center gap-3 hairline-t border-ui-border-base px-4 py-2">
              <Button
                variant={done ? "primary" : "secondary"}
                size="icon-large"
                aria-pressed={done}
                aria-label={done ? `Mark ${t.title} not done` : `Mark ${t.title} done`}
                disabled={!editable || pending || skipped}
                onClick={() => run(() => updateTask(woId, t.id, done ? "pending" : "done"))}
              >
                {done ? <Check className="size-6" /> : <Circle className="size-6 text-ui-fg-icon" />}
              </Button>
              <div className="min-w-0 flex-1">
                <p className={cn("txt-compact-medium-plus", (done || skipped) && "text-ui-fg-subtle", skipped && "line-through")}>{t.title}</p>
                <p className="txt-compact-xsmall text-ui-fg-muted">
                  {[skipped ? "Skipped" : done ? "Done" : t.status === "in_progress" ? "In progress" : "To do", t.action, t.estimatedMinutes ? formatDuration(t.estimatedMinutes) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {editable && !done && (
                <Button
                  variant="transparent"
                  size="small"
                  disabled={pending}
                  onClick={() => run(() => updateTask(woId, t.id, skipped ? "pending" : "skipped"))}
                >
                  {skipped ? <Undo2 /> : <SkipForward />}
                  {skipped ? "Undo Skip" : "Skip"}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
