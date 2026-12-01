"use client";

import { useLayoutEffect, useRef } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";

/**
 * A list of short points edited one per row, stored as newline-separated text. Enter in a row
 * adds the next point; Backspace in an empty row removes it.
 */
export function PointsInput({
  id,
  value,
  onChange,
  onBlur,
  label,
  placeholder,
  addLabel = "Add Point",
  maxPoints = 20,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Names each row for screen readers: "Point 1". */
  label: string;
  placeholder?: string;
  addLabel?: string;
  maxPoints?: number;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const list = useRef<HTMLOListElement>(null);
  const points = value === "" ? [""] : value.split("\n");
  const set = (next: string[]) => onChange(next.join("\n"));
  // Focus the new or previous row as soon as it renders, before the next keystroke.
  const pendingFocus = useRef<number | null>(null);
  const focus = (i: number) => {
    pendingFocus.current = i;
  };
  useLayoutEffect(() => {
    if (pendingFocus.current === null) return;
    list.current?.querySelectorAll("input")[pendingFocus.current]?.focus();
    pendingFocus.current = null;
  });

  function add(at: number) {
    if (points.length >= maxPoints) return;
    set([...points.slice(0, at), "", ...points.slice(at)]);
    focus(at);
  }

  function remove(i: number) {
    const next = points.filter((_, j) => j !== i);
    set(next.length ? next : [""]);
    focus(Math.max(0, i - 1));
  }

  return (
    <div className="flex flex-col gap-2">
      <ol ref={list} className="flex flex-col gap-2">
        {points.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="w-5 shrink-0 text-right text-sm text-muted-foreground tabular-nums" aria-hidden>
              {i + 1}.
            </span>
            <Input
              id={i === 0 ? id : undefined}
              aria-label={`${label} ${i + 1}`}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              value={p}
              placeholder={i === 0 ? placeholder : undefined}
              maxLength={200}
              autoComplete="off"
              onBlur={onBlur}
              onChange={(e) => set(points.map((x, j) => (j === i ? e.target.value.replace(/\n/g, " ") : x)))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (p.trim()) add(i + 1);
                } else if (e.key === "Backspace" && p === "" && points.length > 1) {
                  e.preventDefault();
                  remove(i);
                }
              }}
            />
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} disabled={points.length === 1 && p === ""} onClick={() => remove(i)}>
              <X />
            </Button>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" size="sm" className="ml-7 self-start" disabled={points.length >= maxPoints} onClick={() => add(points.length)}>
        <Plus />
        {addLabel}
      </Button>
    </div>
  );
}

/** Newline-separated points as a list; a single line stays a paragraph. */
export function PointsText({ value, empty = "—", className }: { value: string | null | undefined; empty?: string; className?: string }) {
  const points = (value ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (points.length === 0) return <p className={className ?? "text-sm text-muted-foreground"}>{empty}</p>;
  if (points.length === 1) return <p className={className ?? "text-sm"}>{points[0]}</p>;
  return (
    <ul className={`list-disc pl-5 ${className ?? "text-sm"}`}>
      {points.map((p, i) => (
        <li key={i}>{p}</li>
      ))}
    </ul>
  );
}
