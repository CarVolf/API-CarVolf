"use client";

import { useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { FileText, Paperclip, X } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { ATTACHMENT_ACCEPT, ATTACHMENT_FOLDER, ATTACHMENT_TYPES, attachmentProblem, fileSize, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS, safeFileName, type Attachment } from "@bms-carvolf/core/features/platform/owner-emails/attachments";

const ROUTE = "/admin/emails/attachments";

/** Send one file to storage: straight to Vercel Blob when it's on, else through the upload route. */
async function store(file: File, blob: boolean): Promise<string> {
  if (blob) {
    const r = await upload(`${ATTACHMENT_FOLDER}/${safeFileName(file.name)}`, file, { access: "public", handleUploadUrl: ROUTE, contentType: file.type });
    return r.url;
  }
  const form = new FormData();
  form.set("file", file);
  const res = await fetch(ROUTE, { method: "POST", body: form });
  const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !body.url) throw new Error(body.error ?? "The file couldn't be uploaded.");
  return body.url;
}

/**
 * Files for this email: up to 5, 10 MB together. Each uploads as soon as it's picked, so the
 * email only carries links; remove one and it isn't sent.
 */
export function AttachmentsBox({ value, onChange, blob, error }: { value: Attachment[]; onChange: (next: Attachment[]) => void; blob: boolean; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const total = value.reduce((s, f) => s + f.size, 0);

  async function add(picked: File[]) {
    setProblem(null);
    const all = [...value, ...picked.map((f) => ({ name: f.name, type: f.type, size: f.size }))];
    const bad = attachmentProblem(all);
    if (bad) return setProblem(bad);
    setUploading(picked.map((f) => f.name));
    const added: Attachment[] = [];
    for (const f of picked) {
      try {
        added.push({ name: f.name, url: await store(f, blob), type: f.type, size: f.size });
      } catch (err) {
        setProblem(`${f.name}: ${err instanceof Error ? err.message : "couldn't be uploaded."}`);
      }
    }
    setUploading([]);
    if (added.length) onChange([...value, ...added]);
  }

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 && (
        <ul aria-label="Attached files" className="flex flex-col divide-y divide-border rounded-md border border-border">
          {value.map((f) => (
            <li key={f.url} className="flex items-center gap-3 px-3 py-2 text-sm">
              <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {ATTACHMENT_TYPES[f.type]} · {fileSize(f.size)}
              </span>
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x.url !== f.url))}
                aria-label={`Remove ${f.name}`}
                className="flex size-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={uploading.length > 0 || value.length >= MAX_ATTACHMENTS} onClick={() => input.current?.click()}>
          <Paperclip />
          {uploading.length ? `Uploading ${uploading.length === 1 ? uploading[0] : `${uploading.length} files`}…` : "Attach Files"}
        </Button>
        <span className="text-xs text-muted-foreground tabular-nums">
          {fileSize(total)} of {fileSize(MAX_ATTACHMENT_BYTES)} · {value.length} of {MAX_ATTACHMENTS} files
        </span>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Files to attach"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (picked.length) void add(picked);
        }}
      />
      <p className="text-xs text-muted-foreground">PDF, images, Word, Excel, CSV or text. Up to {MAX_ATTACHMENTS} files, {fileSize(MAX_ATTACHMENT_BYTES)} together.</p>
      {(problem ?? error) && (
        <p className="text-sm text-destructive" role="alert">
          {problem ?? error}
        </p>
      )}
    </div>
  );
}
