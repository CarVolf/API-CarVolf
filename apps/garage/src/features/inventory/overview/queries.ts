import "server-only";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { part, purchaseOrder, purchaseOrderLine, stockLevel, stockMovement, user, workOrder, workOrderLine } from "@/server/db/schema";
import { liveInGarage } from "@/server/db/scope";
import { requireModule } from "@/server/auth/session";
import { availableOf } from "@/features/inventory/parts/stock-helpers";

const OPEN_PO = ["draft", "pending", "partially_received"] as const;

// Active-branch stock; parts with no stock_level row have none.
const availableSql = sql`coalesce(${stockLevel.onHand} - ${stockLevel.reserved}, 0)`;
const lowSql = sql`${availableSql} <= coalesce(${part.reorderLevel}, 0)`;

/** Overview for the active branch (SKUs are garage-wide; stock, value and POs are per branch). */
export async function inventoryOverview() {
  const ctx = await requireModule("inventory");
  const g = ctx.garage.id;
  const b = ctx.branch.id;
  const levelJoin = and(eq(stockLevel.partId, part.id), eq(stockLevel.branchId, b), eq(stockLevel.garageId, g));

  const [[skus], [value], [low], [openPos], lowList, recent] = await Promise.all([
    db.select({ n: count() }).from(part).where(liveInGarage(part, g)),
    db
      .select({ paise: sql<string>`coalesce(round(sum(${stockLevel.onHand} * coalesce(${part.purchasePrice}, 0))), 0)::bigint` })
      .from(part)
      .innerJoin(stockLevel, levelJoin)
      .where(liveInGarage(part, g)),
    db.select({ n: count() }).from(part).leftJoin(stockLevel, levelJoin).where(liveInGarage(part, g, lowSql)),
    db
      .select({ n: count() })
      .from(purchaseOrder)
      .where(and(eq(purchaseOrder.garageId, g), eq(purchaseOrder.branchId, b), inArray(purchaseOrder.status, [...OPEN_PO]))),
    db
      .select({
        id: part.id,
        name: part.name,
        partNumber: part.partNumber,
        unit: part.unit,
        onHand: sql<string>`coalesce(${stockLevel.onHand}, 0)`,
        reserved: sql<string>`coalesce(${stockLevel.reserved}, 0)`,
        reorderLevel: part.reorderLevel,
      })
      .from(part)
      .leftJoin(stockLevel, levelJoin)
      .where(liveInGarage(part, g, lowSql))
      // Emptiest first, relative to the reorder level.
      .orderBy(sql`${availableSql} - coalesce(${part.reorderLevel}, 0)`, asc(part.name))
      .limit(10),
    db
      .select({
        id: stockMovement.id,
        createdAt: stockMovement.createdAt,
        quantity: stockMovement.quantity,
        reason: stockMovement.reason,
        refType: stockMovement.refType,
        partId: part.id,
        partName: part.name,
        unit: part.unit,
        by: user.name,
        poId: purchaseOrder.id,
        poNumber: purchaseOrder.number,
        woNumber: workOrder.number,
      })
      .from(stockMovement)
      .innerJoin(part, eq(part.id, stockMovement.partId))
      .leftJoin(user, eq(user.id, stockMovement.createdBy))
      .leftJoin(purchaseOrderLine, and(eq(stockMovement.refType, "purchase_order_line"), eq(purchaseOrderLine.id, stockMovement.refId)))
      .leftJoin(purchaseOrder, and(eq(purchaseOrder.id, purchaseOrderLine.purchaseOrderId), eq(purchaseOrder.garageId, g)))
      .leftJoin(workOrderLine, and(eq(stockMovement.refType, "work_order_line"), eq(workOrderLine.id, stockMovement.refId)))
      .leftJoin(workOrder, and(eq(workOrder.id, workOrderLine.workOrderId), eq(workOrder.garageId, g)))
      .where(and(eq(stockMovement.garageId, g), eq(stockMovement.branchId, b)))
      .orderBy(desc(stockMovement.createdAt), desc(stockMovement.id))
      .limit(10),
  ]);

  return {
    branchName: ctx.branch.name,
    stats: { skus: skus!.n, stockValue: Number(value?.paise ?? 0), lowStock: low!.n, openPos: openPos!.n },
    lowStock: lowList.map((r) => ({ ...r, available: availableOf(r.onHand, r.reserved) })),
    recent,
  };
}
