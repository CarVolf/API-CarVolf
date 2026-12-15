"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "../../../server/db";
import { updateGarageTags } from "../../../server/cache-tags";
import { assertGarage, ForbiddenError } from "../../../server/auth/session";
import { logActivity } from "../../../server/audit";
import { StockError } from "../../../server/inventory/stock";
import type { ActionResult } from "../../../lib/action";
import { eraseEstimate, EraseError, eraseInvoice, erasePurchaseOrder, eraseServiceOrder, recordNumber, type EraseKind } from "./erase-records";

const LIST: Record<EraseKind, string> = {
  service_order: "/job-sheets",
  estimate: "/estimates",
  invoice: "/invoices",
  purchase_order: "/inventory/purchase-orders",
};

const input = z.object({
  kind: z.enum(["service_order", "estimate", "invoice", "purchase_order"]),
  id: z.uuid(),
  confirm: z.string().trim(),
});

/**
 * Super Admin, in support mode only: permanently delete one record of the open garage after
 * typing its number. Written to the garage's activity log as CarVolf Support.
 */
export async function eraseGarageRecord(raw: z.input<typeof input>): Promise<ActionResult<{ href: string }>> {
  let ctx;
  try {
    ctx = await assertGarage();
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  if (!ctx.support || ctx.platform?.role !== "super_admin") return { ok: false, message: "Only a CarVolf Super Admin can delete this." };
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "This record no longer exists." };
  const { kind, id, confirm } = parsed.data;
  const g = ctx.garage.id;
  try {
    const done = await db.transaction(async (tx) => {
      const number = await recordNumber(tx, g, kind, id);
      if (!number) throw new EraseError("This record no longer exists.");
      if (confirm.toUpperCase() !== number.toUpperCase()) throw new EraseError(`Type ${number} to confirm.`);
      const r =
        kind === "service_order"
          ? await eraseServiceOrder(tx, g, id, ctx.user.id)
          : kind === "estimate"
            ? await eraseEstimate(tx, g, id)
            : kind === "invoice"
              ? await eraseInvoice(tx, g, id, ctx.user.id)
              : await erasePurchaseOrder(tx, g, id);
      await logActivity(tx, ctx, { action: "delete", entityType: kind, entityId: id, summary: `Permanently deleted ${r.label} ${r.number} (CarVolf Super Admin)` });
      return r;
    });
    revalidatePath(LIST[kind]);
    updateGarageTags(g);
    return { ok: true, data: { href: LIST[kind] }, message: `${done.label} ${done.number} deleted.` };
  } catch (err) {
    if (err instanceof EraseError || err instanceof StockError) return { ok: false, message: err.message };
    throw err;
  }
}
