"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { ScrollRegion } from "@bms-carvolf/ui/scroll-region";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { cancelLeave, decideLeave } from "@bms-carvolf/core/features/attendance/actions";
import { LeaveStatusBadge } from "./day-badge";

export type LeaveTableRow = {
  id: string;
  staffName?: string;
  employeeCode?: string;
  type: string;
  dates: string;
  days: number;
  reason: string;
  applied: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  canDecide: boolean;
  canCancel: boolean;
};

type Confirm = { row: LeaveTableRow; kind: "reject" | "cancel" };

/** Leave requests with Approve / Reject / Cancel where the person may. `showStaff` off for My Attendance. */
export function LeaveTable({ rows, showStaff = true, label }: { rows: LeaveTableRow[]; showStaff?: boolean; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const anyActions = rows.some((r) => r.canDecide || r.canCancel);

  function run(fn: () => ReturnType<typeof cancelLeave>) {
    startTransition(async () => {
      const r = await fn();
      setConfirm(null);
      if (!r.ok) return void toast.error(r.message);
      toast.success(r.message);
      router.refresh();
    });
  }

  return (
    <>
      <ScrollRegion label={label}>
        <Table>
          <TableHeader>
            <TableRow>
              {showStaff && <TableHead>Staff</TableHead>}
              <TableHead>Type</TableHead>
              <TableHead>Dates</TableHead>
              <TableHead className="text-right">Days</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Applied</TableHead>
              <TableHead>Status</TableHead>
              {anyActions && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                {showStaff && (
                  <TableCell>
                    <span className="font-medium">{r.staffName}</span>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{r.employeeCode}</span>
                    </p>
                  </TableCell>
                )}
                <TableCell className="whitespace-nowrap">{r.type}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{r.dates}</TableCell>
                <TableCell className="text-right tabular-nums">{r.days}</TableCell>
                <TableCell className="max-w-64 truncate" title={r.reason}>
                  {r.reason}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{r.applied}</TableCell>
                <TableCell>
                  <LeaveStatusBadge status={r.status} />
                </TableCell>
                {anyActions && (
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {r.canDecide && (
                        <>
                          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => decideLeave(r.id, "approved"))}>
                            <Check />
                            Approve
                          </Button>
                          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirm({ row: r, kind: "reject" })}>
                            <X />
                            Reject
                          </Button>
                        </>
                      )}
                      {r.canCancel && !r.canDecide && (
                        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirm({ row: r, kind: "cancel" })}>
                          Cancel Leave
                        </Button>
                      )}
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollRegion>
      <PresenceFor value={confirm}>
        {(c, open) => (
          <Dialog open={open} onOpenChange={(v) => !v && setConfirm(null)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {c.kind === "reject" ? "Reject" : "Cancel"} {c.row.type.toLowerCase()}
                  {c.row.staffName ? ` for ${c.row.staffName}` : ""}?
                </DialogTitle>
                <DialogDescription>
                  {c.row.dates} · {c.row.days} day{c.row.days === 1 ? "" : "s"}.
                  {c.kind === "cancel" && c.row.status === "approved" ? " Its days come off the register." : ""}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setConfirm(null)}>
                  Keep
                </Button>
                <Button variant="destructive" disabled={pending} onClick={() => run(() => (c.kind === "reject" ? decideLeave(c.row.id, "rejected") : cancelLeave(c.row.id)))}>
                  {c.kind === "reject" ? "Reject Leave" : "Cancel Leave"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </PresenceFor>
    </>
  );
}
