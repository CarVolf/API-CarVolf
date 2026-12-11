"use server";

import { revalidatePath } from "next/cache";
import { notify } from "@/features/notifications/notify";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { part, supplier } from "@bms-carvolf/database/schema";
import { logActivity } from "@/server/audit";
import { assertCan, ForbiddenError } from "@/server/auth/session";
import { StockError, adjustStock } from "@/server/inventory/stock";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { formatQty } from "@/lib/quantity";
import { fillWaitingSheets, lockSheetsWaitingFor } from "@/features/job-sheets/service";
import { partInNote, recordPartInSchema, type RecordPartInInput } from "./schemas";

/**
 * Record parts received without a purchase order (a walk-in purchase, a local shop's bill).
 * Each line adds stock at the active branch through the stock service (reason "purchase_receipt",
 * linked to the supplier when one is chosen), all in one transaction with one activity entry.
 * Open job cards at the branch waiting on these parts then get their pending lines reserved,
 * oldest card first, in the same transaction (as a PO receipt does).
 */
export async function recordPartIn(input: RecordPartInInput): Promise<ActionResult<{ count: number; reservedForJobs: number }>> {
  let ctx;
  try {
    ctx = await assertCan("inventory", "edit");
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  const parsed = recordPartInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const g = ctx.garage.id;

  const [sup] = v.supplierId
    ? await db.select({ id: supplier.id, name: supplier.name }).from(supplier).where(and(eq(supplier.id, v.supplierId), eq(supplier.garageId, g), isNull(supplier.deletedAt)))
    : [];
  if (v.supplierId && !sup) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { supplierId: ["This supplier no longer exists."] } };

  const ids = [...new Set(v.lines.map((l) => l.partId))];
  const parts = await db
    .select({ id: part.id, name: part.name, unit: part.unit })
    .from(part)
    .where(and(eq(part.garageId, g), inArray(part.id, ids), isNull(part.deletedAt)));
  const byId = new Map(parts.map((p) => [p.id, p]));
  const missing = v.lines.findIndex((l) => !byId.has(l.partId));
  if (missing >= 0) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { [`lines.${missing}.partId`]: ["This part no longer exists."] } };

  const note = partInNote(v);
  let reservedForJobs = 0;
  try {
    reservedForJobs = await db.transaction(async (tx) => {
      // Lock the waiting job cards before stock moves (sheet → stock lock order).
      const waiting = await lockSheetsWaitingFor(tx, g, ctx.branch.id, ids);
      for (const l of v.lines) {
        await adjustStock(
          tx,
          { garageId: g, branchId: ctx.branch.id, partId: l.partId, userId: ctx.user.id },
          { quantity: l.quantity, reason: "purchase_receipt", unitCost: l.unitCost, refType: sup ? "supplier" : undefined, refId: sup?.id, note },
        );
      }
      const first = byId.get(v.lines[0]!.partId)!;
      const what = v.lines.length === 1 ? `${formatQty(v.lines[0]!.quantity, first.unit)} ${first.name}` : `${v.lines.length} parts`;
      await logActivity(tx, ctx, {
        action: "create",
        entityType: "stock",
        entityId: ctx.branch.id,
        summary: `Recorded part in: ${what}${sup ? ` from ${sup.name}` : ""}${v.billNo ? ` (bill ${v.billNo})` : ""}`,
        after: { supplierId: sup?.id ?? null, billNo: v.billNo ?? null, lines: v.lines },
      });
      // One notification for the whole receipt, not one per line.
      await notify(tx, ctx, {
        event: "stock_updated",
        module: "inventory",
        branchId: ctx.branch.id,
        title: `Part in: ${what}`,
        body: [sup ? `From ${sup.name}` : null, v.billNo ? `Bill ${v.billNo}` : null, ctx.branch.name].filter(Boolean).join(" · "),
        entityType: v.lines.length === 1 ? "part" : "stock",
        entityId: v.lines.length === 1 ? v.lines[0]!.partId : ctx.branch.id,
      });
      return fillWaitingSheets(tx, ctx, waiting, v.billNo ? `part in (bill ${v.billNo})` : "part in");
    });
  } catch (err) {
    if (err instanceof StockError) return { ok: false, message: err.message };
    throw err;
  }
  revalidatePath("/inventory/part-in");
  revalidatePath("/inventory/parts");
  revalidatePath("/job-sheets");
  const held = reservedForJobs ? ` ${reservedForJobs} pending ${reservedForJobs === 1 ? "part" : "parts"} now reserved for job cards.` : "";
  return {
    ok: true,
    data: { count: v.lines.length, reservedForJobs },
    message: (v.lines.length === 1 ? "Part added to stock." : `${v.lines.length} parts added to stock.`) + held,
  };
}
