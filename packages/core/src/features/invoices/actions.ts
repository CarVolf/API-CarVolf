"use server";

import { emailAfterResponse } from "../../server/email/later";
import { emailInvoice } from "../../server/email/customer";
import { db } from "../../server/db";
import { assertCan, ForbiddenError } from "../../server/auth/session";
import { StockError } from "../../server/inventory/stock";
import { can } from "@bms-carvolf/authorization/access";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import type { Right } from "@bms-carvolf/config/modules";
import { searchOwnerOptions } from "../vehicles/queries";
import type { OwnerOption } from "../vehicles/schemas";
import { issueDraftInvoice, reissueInvoice, saveInvoiceDraft, voidAndRestock } from "./drafts";
import { billingCustomer, type BillingCustomer } from "./queries";
import { invoiceSchema, issueSchema, voidSchema, type InvoiceInput, type IssueInput, type VoidInput } from "./schemas";
import { InvoiceError } from "./service";

/*
 * Thin wrappers: assertCan first, Zod, then one transaction in drafts.ts (which writes the
 * activity log and job timeline). Business-rule violations come back as a message.
 * Rights: new draft invoices.create · edit/issue invoices.edit · void invoices.delete.
 */

async function guard(right: Right) {
  try {
    return { ctx: await assertCan("invoices", right) };
  } catch (err) {
    if (err instanceof ForbiddenError) return { error: { ok: false as const, message: err.message } };
    throw err;
  }
}

function known(err: unknown): ActionResult<never> {
  if (err instanceof InvoiceError || err instanceof StockError) return { ok: false, message: err.message };
  throw err;
}

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/**
 * Save the builder: a new counter sale (`invoiceId` omitted, invoices.create) or a draft
 * (invoices.edit). intent "issue" also issues it in the same transaction (invoices.edit).
 */
export async function saveInvoice(invoiceId: string | null, input: InvoiceInput): Promise<ActionResult<{ id: string; number: string | null }>> {
  const g = await guard(invoiceId ? "edit" : "create");
  if (g.error) return g.error;
  if (invoiceId !== null && !isUuid(invoiceId)) return { ok: false, message: "This invoice no longer exists." };
  const parsed = invoiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const issue = v.intent === "issue";
  if (issue && !can(g.ctx.access, "invoices", "edit")) return { ok: false, message: "You don't have permission to issue invoices. Save it as a draft." };
  const draft = {
    customerId: v.customerId || null,
    vehicleId: v.vehicleId || null,
    customerGstin: v.customerGstin,
    placeOfSupplyStateId: v.placeOfSupplyStateId,
    withGst: v.withGst,
    lines: v.lines,
    dueDate: v.dueDate,
    notes: v.notes ?? null,
    terms: v.terms ?? null,
  };
  try {
    const r = await db.transaction(async (tx) => {
      const saved = await saveInvoiceDraft(tx, g.ctx, invoiceId ? { invoiceId } : { branchId: g.ctx.branch.id }, draft);
      const issued = issue ? await issueDraftInvoice(tx, g.ctx, saved.id, { dueDate: v.dueDate }) : null;
      return { id: saved.id, number: issued?.number ?? null };
    });
    if (r.number) emailAfterResponse(() => emailInvoice(g.ctx.garage.id, r.id));
    return { ok: true, data: r, message: r.number ? `${r.number} issued.` : "Draft saved. Issue it when the customer is ready to pay." };
  } catch (err) {
    return known(err);
  }
}

export async function issueInvoiceAction(id: string, input: IssueInput): Promise<ActionResult<{ number: string }>> {
  const g = await guard("edit");
  if (g.error) return g.error;
  if (!isUuid(id)) return { ok: false, message: "This invoice no longer exists." };
  const parsed = issueSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  try {
    const r = await db.transaction((tx) => issueDraftInvoice(tx, g.ctx, id, { dueDate: parsed.data.dueDate || null }));
    emailAfterResponse(() => emailInvoice(g.ctx.garage.id, id));
    return { ok: true, data: r, message: `${r.number} issued.` };
  } catch (err) {
    return known(err);
  }
}

export async function voidInvoiceAction(id: string, input: VoidInput): Promise<ActionResult> {
  const g = await guard("delete");
  if (g.error) return g.error;
  if (!isUuid(id)) return { ok: false, message: "This invoice no longer exists." };
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  try {
    const r = await db.transaction((tx) => voidAndRestock(tx, g.ctx, id, parsed.data.reason));
    const stock = r.restocked ? ` ${r.restocked} part line${r.restocked === 1 ? "" : "s"} returned to stock.` : "";
    return { ok: true, data: undefined, message: `${r.number} voided. The number stays on record.${stock}` };
  } catch (err) {
    return known(err);
  }
}

/** New draft from a voided job invoice. Needs invoices.create. */
export async function reissueInvoiceAction(id: string): Promise<ActionResult<{ id: string }>> {
  const g = await guard("create");
  if (g.error) return g.error;
  if (!isUuid(id)) return { ok: false, message: "This invoice no longer exists." };
  try {
    const r = await db.transaction((tx) => reissueInvoice(tx, g.ctx, id));
    return { ok: true, data: r, message: "New draft created from the voided invoice. Check it, then issue." };
  } catch (err) {
    return known(err);
  }
}

/** Counter-sale customer search: up to 10 by name, mobile or code. */
export async function searchBillingCustomers(q: string): Promise<ActionResult<OwnerOption[]>> {
  const g = await guard("create");
  if (g.error) return g.error;
  if (typeof q !== "string") return { ok: true, data: [] };
  return { ok: true, data: await searchOwnerOptions(g.ctx.garage.id, q.slice(0, 100)) };
}

/** The picked customer's GSTIN, state and vehicles. */
export async function getBillingCustomer(id: string): Promise<ActionResult<BillingCustomer>> {
  const g = await guard("create");
  if (g.error) return g.error;
  const c = await billingCustomer(g.ctx.garage.id, id);
  if (!c) return { ok: false, message: "Customer not found." };
  return { ok: true, data: c };
}
