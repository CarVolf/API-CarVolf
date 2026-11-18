"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, Check, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Presence } from "@/components/ui/presence";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { approvalStatus } from "@/config/status";
import { approveChangeRequestAction, rejectChangeRequestAction } from "./actions";
import type { ApprovalCard as Card, DisplayValue } from "./queries";

function Value({ v, strong }: { v: DisplayValue; strong?: boolean }) {
  return (
    <span className={cn(v.empty ? "text-ui-fg-muted" : strong ? "text-ui-fg-base txt-compact-medium-plus" : "text-ui-fg-base", v.mono && !v.empty && "font-mono")}>
      {v.text}
    </span>
  );
}

function Notice({ tone, children }: { tone: "warning" | "error"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-inner hairline px-3 py-2 txt-compact-small",
        tone === "error" ? "border-ui-tag-red-border bg-ui-tag-red-bg text-ui-tag-red-text" : "border-ui-tag-orange-border bg-ui-tag-orange-bg text-ui-tag-orange-text",
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export function ApprovalCard({ card }: { card: Card }) {
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  const tag = approvalStatus[card.status];
  const pending = card.status === "pending";
  const blocked = Boolean(card.invalid) || card.targetMissing;

  return (
    <article className="flex flex-col gap-4 rounded-card hairline border-ui-border-base bg-ui-bg-base p-4" aria-labelledby={`req-${card.id}`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`req-${card.id}`} className="h3-core text-ui-fg-base">
            <Link href={`/admin/garages/${card.garage.id}`} className="hover:text-ui-fg-interactive">
              {card.garage.name}
            </Link>
            {card.branchName && <span className="text-ui-fg-subtle"> · {card.branchName}</span>}
          </h2>
          <p className="mt-0.5 txt-compact-small text-ui-fg-muted">
            <span className="font-mono">{card.garage.code}</span> · Requested by {card.requestedBy ?? "a former staff member"} on {formatDateTime(card.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge>{card.type}</Badge>
          <Badge color={tag.color}>{tag.label}</Badge>
        </div>
      </header>

      <div className="overflow-hidden rounded-inner hairline border-ui-border-base">
        <Table label="Requested change">
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">Field</TableHead>
              <TableHead>{pending ? "Current" : "Before"}</TableHead>
              <TableHead>Requested</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow className="[tbody_&]:hover:bg-transparent">
              <th scope="row" className="px-4 py-3 text-left align-middle font-normal text-ui-fg-subtle">
                {card.label}
              </th>
              <TableCell>
                <Value v={card.current} />
              </TableCell>
              <TableCell>
                <Value v={card.requested} strong />
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {pending && card.stale && (
        <Notice tone="warning">
          The {card.label} changed after this request was filed. It was <Value v={card.filed} /> then. Approving replaces today&apos;s value.
        </Notice>
      )}
      {pending && card.targetMissing && <Notice tone="error">The record this request changes no longer exists. Reject the request.</Notice>}
      {pending && card.invalid && <Notice tone="error">{card.invalid} Reject the request and ask the garage to file it again.</Notice>}
      {pending && card.warnings.map((w) => <Notice key={w} tone="warning">{w}</Notice>)}

      {!pending && (
        <p className="txt-compact-small text-ui-fg-subtle">
          {tag.label} by {card.reviewedBy ?? "CarVolf"}
          {card.reviewedAt ? ` on ${formatDateTime(card.reviewedAt)}` : ""}
          {card.reviewNote ? (
            <>
              : <span className="text-ui-fg-base">{card.reviewNote}</span>
            </>
          ) : null}
        </p>
      )}

      {pending && (
        <footer className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" onClick={() => setDialog("reject")}>
            <X />
            Reject
          </Button>
          <Button onClick={() => setDialog("approve")} disabled={blocked}>
            <Check />
            Approve
          </Button>
        </footer>
      )}

      <Presence open={dialog === "approve"}>{(o) => <ApproveDialog card={card} open={o} onClose={() => setDialog(null)} />}</Presence>
      <Presence open={dialog === "reject"}>{(o) => <RejectDialog card={card} open={o} onClose={() => setDialog(null)} />}</Presence>
    </article>
  );
}

function ApproveDialog({ card, open, onClose }: { card: Card; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const mustAcknowledge = card.stale && !acknowledged;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mustAcknowledge) {
      setError("Confirm you want to replace the current value.");
      return;
    }
    startTransition(async () => {
      const r = await approveChangeRequestAction(card.id, { note, acknowledgeStale: card.stale && acknowledged });
      if (!r.ok) {
        setError(r.message);
        if (r.fieldErrors?.stale) router.refresh();
        return;
      }
      toast.success(r.message);
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Approve {card.label} change?</DialogTitle>
          <DialogDescription>
            {card.garage.name}
            {card.branchName ? ` · ${card.branchName}` : ""} gets <Value v={card.requested} /> straight away.
          </DialogDescription>
        </DialogHeader>
        <form id={`approve-${card.id}`} method="post" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {card.stale && (
            <label className="flex items-start gap-2 txt-compact-small text-ui-fg-base">
              <Checkbox className="mt-0.5" checked={acknowledged} onCheckedChange={(v) => setAcknowledged(Boolean(v))} />
              <span>
                Replace the current value <Value v={card.current} />, which changed after the request was filed.
              </span>
            </label>
          )}
          <FormField label="Note" help="Optional. Kept with the request.">
            {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} />}
          </FormField>
          {error && <p className="txt-compact-small text-ui-fg-error" role="alert">{error}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
          <Button type="submit" form={`approve-${card.id}`} disabled={pending}>
            {pending ? "Approving…" : "Approve Change"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({ card, open, onClose }: { card: Card; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (note.trim().length < 3) {
      setError("Enter why the change is rejected.");
      return;
    }
    startTransition(async () => {
      const r = await rejectChangeRequestAction(card.id, { note });
      if (!r.ok) {
        setError(r.fieldErrors?.note?.[0] ?? r.message);
        return;
      }
      toast.success(r.message);
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject {card.label} change?</DialogTitle>
          <DialogDescription>The current value stays. The note is kept with the request and in the garage&apos;s activity log.</DialogDescription>
        </DialogHeader>
        <form id={`reject-${card.id}`} method="post" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <FormField label="Reason" required error={error ?? undefined}>
            {(p) => (
              <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder="GSTIN belongs to a different legal entity" />
            )}
          </FormField>
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
          <Button type="submit" form={`reject-${card.id}`} disabled={pending}>
            {pending ? "Rejecting…" : "Reject Change"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
