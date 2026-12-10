"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LogIn, LogOut, PencilLine, Users } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { ScrollRegion } from "@bms-carvolf/ui/scroll-region";
import { EmptyState } from "@/components/layout/empty-state";
import { checkInStaff, checkOutStaff } from "@bms-carvolf/core/features/attendance/actions";
import { DayBadge } from "./day-badge";
import { MarkDayDialog, type MarkTarget } from "./mark-dialog";
import type { DayKind } from "@bms-carvolf/core/features/attendance/rules";

export type TodayRow = {
  staffId: string;
  name: string;
  employeeCode: string;
  role: string;
  shift: string;
  inLabel: string;
  outLabel: string;
  worked: string;
  source: string;
  kind: DayKind;
  statusLabel?: string;
  canCheckIn: boolean;
  canCheckOut: boolean;
  mark: MarkTarget;
};

export function TodayBoard({ rows, rights }: { rows: TodayRow[]; rights: { create: boolean; edit: boolean; delete: boolean } }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [marking, setMarking] = useState<MarkTarget | null>(null);

  function run(staffId: string, fn: (id: string) => ReturnType<typeof checkInStaff>) {
    setBusy(staffId);
    startTransition(async () => {
      const r = await fn(staffId);
      setBusy(null);
      if (!r.ok) return void toast.error(r.message);
      toast.success(r.message);
      router.refresh();
    });
  }

  if (!rows.length) {
    return (
      <EmptyState
        icon={Users}
        title="No active staff yet."
        description="Add staff in Staff Management to keep their attendance."
        action={
          <Button asChild variant="outline">
            <Link href="/staff">Open Staff</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <ScrollRegion label="Today's attendance">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Staff</TableHead>
              <TableHead>Shift</TableHead>
              <TableHead>In</TableHead>
              <TableHead>Out</TableHead>
              <TableHead className="text-right">Worked</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Status</TableHead>
              {rights.create && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.staffId}>
                <TableCell>
                  <Link href={`/attendance/calendar?staff=${r.staffId}`} className="font-medium hover:underline">
                    {r.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {r.role} · <span className="font-mono">{r.employeeCode}</span>
                  </p>
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{r.shift}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{r.inLabel}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{r.outLabel}</TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">{r.worked}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{r.source}</TableCell>
                <TableCell>
                  <DayBadge kind={r.kind} label={r.statusLabel} />
                </TableCell>
                {rights.create && (
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {r.canCheckIn && (
                        <Button size="sm" variant="outline" disabled={pending && busy === r.staffId} onClick={() => run(r.staffId, checkInStaff)}>
                          <LogIn />
                          Check In
                        </Button>
                      )}
                      {r.canCheckOut && (
                        <Button size="sm" variant="outline" disabled={pending && busy === r.staffId} onClick={() => run(r.staffId, checkOutStaff)}>
                          <LogOut />
                          Check Out
                        </Button>
                      )}
                      <Button size="icon-sm" variant="ghost" aria-label={`Mark attendance for ${r.name}`} onClick={() => setMarking(r.mark)}>
                        <PencilLine />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollRegion>
      <PresenceFor value={marking}>
        {(target, o) => <MarkDayDialog key={`${target.staffId}:${target.day}`} open={o} onOpenChange={(v) => !v && setMarking(null)} target={target} canEdit={rights.edit} canClear={rights.delete} />}
      </PresenceFor>
    </>
  );
}
