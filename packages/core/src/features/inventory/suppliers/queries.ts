import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "../../../server/db";
import { purchaseOrder, supplier } from "@bms-carvolf/database/schema";
import { liveInGarage } from "@bms-carvolf/database/scope";
import { requireModule, type GarageContext } from "../../../server/auth/session";
import { can } from "@bms-carvolf/authorization/access";
import { offsetOf, type ListParams } from "../../../lib/list-params";
import { maskBankDetails, type BankDetails } from "./schemas";

export const SUPPLIER_SORT = ["name", "created"] as const;
/** POs that still tie a supplier down: not yet received in full, not cancelled. */
export const OPEN_PO_STATUSES = ["draft", "pending", "partially_received"] as const;

export type SupplierRow = {
  id: string;
  name: string;
  type: string | null;
  contactPerson: string | null;
  phone: string | null;
  gstin: string | null;
  paymentTermsDays: number | null;
  isDefault: boolean;
  isActive: boolean;
  openPos: number;
};

export async function listSuppliers(params: ListParams, filters: { status?: string } = {}, scope?: GarageContext) {
  const ctx = scope ?? (await requireModule("inventory"));
  const g = ctx.garage.id;
  const q = params.q?.trim();
  const search = q
    ? or(
        ilike(supplier.name, `%${q}%`),
        ilike(supplier.contactPerson, `%${q}%`),
        ilike(supplier.gstin, `%${q}%`),
        ilike(supplier.phone, `%${q.replace(/\D/g, "") || q}%`),
      )
    : undefined;
  const status = filters.status === "active" ? eq(supplier.isActive, true) : filters.status === "inactive" ? eq(supplier.isActive, false) : undefined;
  const where = liveInGarage(supplier, g, search as SQL | undefined, status);

  const openSq = db
    .select({ supplierId: purchaseOrder.supplierId, n: count().as("n") })
    .from(purchaseOrder)
    .where(and(eq(purchaseOrder.garageId, g), inArray(purchaseOrder.status, [...OPEN_PO_STATUSES])))
    .groupBy(purchaseOrder.supplierId)
    .as("o");

  const sortCol = params.sort?.field === "name" ? supplier.name : supplier.createdAt;
  const order = params.sort ? (params.sort.dir === "desc" ? desc(sortCol) : asc(sortCol)) : asc(supplier.name);

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: supplier.id,
        name: supplier.name,
        type: supplier.type,
        contactPerson: supplier.contactPerson,
        phone: supplier.phone,
        gstin: supplier.gstin,
        paymentTermsDays: supplier.paymentTermsDays,
        isDefault: supplier.isDefault,
        isActive: supplier.isActive,
        openPos: sql<number>`coalesce(${openSq.n}, 0)::int`,
      })
      .from(supplier)
      .leftJoin(openSq, eq(openSq.supplierId, supplier.id))
      .where(where)
      .orderBy(order, asc(supplier.id))
      .limit(params.size)
      .offset(offsetOf(params)),
    db.select({ total: count() }).from(supplier).where(where),
  ]);
  return { rows: rows as SupplierRow[], total };
}

/**
 * One supplier with its purchase orders. Bank details come back in full only with the
 * inventory "settings" right; otherwise the account number is masked here, on the server.
 */
export async function getSupplier(id: string) {
  const ctx = await requireModule("inventory");
  const g = ctx.garage.id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(supplier).where(liveInGarage(supplier, g, eq(supplier.id, id)));
  if (!row) return null;
  const canSeeBank = can(ctx.access, "inventory", "settings");
  const bank = (row.bankDetails ?? null) as BankDetails | null;

  const orders = await db
    .select({
      id: purchaseOrder.id,
      number: purchaseOrder.number,
      status: purchaseOrder.status,
      createdAt: purchaseOrder.createdAt,
      expectedDate: purchaseOrder.expectedDate,
      total: purchaseOrder.total,
    })
    .from(purchaseOrder)
    .where(and(eq(purchaseOrder.garageId, g), eq(purchaseOrder.supplierId, id)))
    .orderBy(desc(purchaseOrder.createdAt))
    .limit(100);

  return {
    supplier: { ...row, bankDetails: canSeeBank ? bank : maskBankDetails(bank) },
    canSeeBank,
    orders,
    openPos: orders.filter((o) => (OPEN_PO_STATUSES as readonly string[]).includes(o.status)).length,
  };
}
