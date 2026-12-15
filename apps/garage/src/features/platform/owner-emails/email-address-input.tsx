"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Input } from "@bms-carvolf/ui/input";
import { MAX_TYPED_EMAILS, parseEmailList } from "@bms-carvolf/core/features/platform/owner-emails/schemas";

/**
 * Addresses typed or pasted one after another: Enter, comma, semicolon or space adds what's typed;
 * a pasted list is split. Each added address shows as a removable tag; anything that isn't an
 * address stays in the box with a message.
 */
export function EmailAddressInput({
  id,
  value,
  onChange,
  error,
  ...a11y
}: {
  id?: string;
  value: string[];
  onChange: (next: string[]) => void;
  error?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState<string | null>(null);
  const full = value.length >= MAX_TYPED_EMAILS;

  function add(raw: string) {
    const { valid, invalid } = parseEmailList(raw);
    const room = MAX_TYPED_EMAILS - value.length;
    const fresh = valid.filter((e) => !value.includes(e));
    if (fresh.length) onChange([...value, ...fresh.slice(0, room)]);
    const dropped = fresh.length > room ? fresh.length - room : 0;
    setText(invalid.join(" "));
    setBad(
      invalid.length
        ? `Not an email address: ${invalid.join(", ")}`
        : dropped
          ? `Only ${MAX_TYPED_EMAILS} addresses fit; ${dropped} left out.`
          : null,
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Input
        id={id}
        type="text"
        inputMode="email"
        autoComplete="off"
        spellCheck={false}
        aria-describedby={a11y["aria-describedby"]}
        aria-invalid={a11y["aria-invalid"] ?? (bad ? true : undefined)}
        value={text}
        disabled={full}
        placeholder={full ? `${MAX_TYPED_EMAILS} addresses added` : "name@example.com"}
        onChange={(e) => {
          setBad(null);
          setText(e.target.value);
        }}
        onKeyDown={(e) => {
          if (["Enter", ",", ";", " "].includes(e.key)) {
            e.preventDefault();
            if (text.trim()) add(text);
          } else if (e.key === "Backspace" && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onPaste={(e) => {
          e.preventDefault();
          add(`${text} ${e.clipboardData.getData("text")}`);
        }}
        onBlur={() => text.trim() && add(text)}
      />
      {(bad ?? error) && (
        <p className="text-sm text-destructive" role="alert">
          {bad ?? error}
        </p>
      )}
      {value.length > 0 && (
        <ul aria-label="Added addresses" className="flex flex-wrap gap-2">
          {value.map((email) => (
            <li key={email} className="flex items-center gap-1 rounded-md border border-border bg-background py-1 pr-1 pl-2 text-sm">
              <span className="max-w-64 truncate">{email}</span>
              <button
                type="button"
                onClick={() => onChange(value.filter((e) => e !== email))}
                aria-label={`Remove ${email}`}
                className="flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
