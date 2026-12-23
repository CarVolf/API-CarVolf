import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, asc, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import type { Db } from "@bms-carvolf/core/server/db";
import { decisionStatus, decisionTotals, standingApproval } from "@bms-carvolf/core/features/claims/schemas";
import type { EstimateLineDraft } from "@bms-carvolf/core/features/estimates/schemas";
import { approveEstimate, createEstimate, rejectEstimate, updateEstimate } from "@bms-carvolf/core/features/estimates/service";
import { QC_SECTIONS } from "@bms-carvolf/core/config/checklists";
import { completeInspection, startInspection } from "@bms-carvolf/core/features/inspections/service";
import { addWorkOrderLines, createWorkOrder, issueReservedParts } from "@bms-carvolf/core/features/job-sheets/service";
import { completeAwaitingQc, completeWork, startWorkOrder } from "@bms-carvolf/core/features/job-sheets/workflow";
import { submitQcCheck } from "@bms-carvolf/core/features/qc/service";
import { toMilli } from "@bms-carvolf/core/lib/quantity";
import { adjustStock, readLevel } from "@bms-carvolf/core/server/inventory/stock";
import { checkInVehicle, type ServiceActor } from "@bms-carvolf/core/features/jobs/service";

const url = process.env.TEST_DATABASE_URL;

/*
 * The insurer's decision line by line, how it survives a revised estimate, and what waits for it: the
 * web's claim-decision.test.ts without the claim actions, which this API doesn't have. Here a claim and
 * its decision are written straight to the database.
 */
describe.skipIf(!url)("insurer's decision (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 4 });
  const db = drizzle(pool, { schema, casing: "snake_case" }) as unknown as Db;
  const stamp = Date.now().toString().slice(-8);
  const userId = `dec-${stamp}`;
  const garages: string[] = [];
  let insurerId = "";
  let partId = "";
  let ctx: ServiceActor & { branches: { id: string }[] };
  let seq = 0;

  const labour = (description: string, unitPrice: number, panel?: EstimateLineDraft["panel"], over: Partial<EstimateLineDraft> = {}): EstimateLineDraft => ({ kind: "labour", garageServiceId: null, partId: null, description, quantity: "1", unitPrice, taxRate: 1800, minutes: null, panel, ...over });
  const draft = (lines: EstimateLineDraft[], discountValue = "") => ({ lines, discountMode: "amount" as const, discountValue, withGst: true, notes: null });
  const visit = async () => {
    const garageId = ctx.garage.id;
    const n = ++seq;
    const [c] = await db.insert(schema.customer).values({ garageId, code: `CU-${n}`, name: `Ravi ${n}`, phone: `+91982902${1000 + n}` }).returning({ id: schema.customer.id });
    const [v] = await db.insert(schema.vehicle).values({ garageId, customerId: c!.id, make: "Maruti", model: "Swift", registrationNo: `RJ14DC${n}`, registrationKey: `RJ14DC${stamp}${n}`, qrToken: `dec-${stamp}-${n}` }).returning({ id: schema.vehicle.id });
    return { customerId: c!.id, vehicleId: v!.id, branchId: ctx.branches[0]!.id, source: "walk_in" as const, complaint: "", odometerIn: 100 };
  };
  const addClaim = async (jobId: string, kind: "cashless" | "reimbursement" = "cashless") =>
    (await db.insert(schema.insuranceClaim).values({ garageId: ctx.garage.id, jobId, number: `CLM-${++seq}`, insurerId, kind, status: "estimate_sent", policyNo: "POL-1", accidentOn: "2026-12-01", excess: 1000_00 }).returning())[0]!;
  const bodyJob = async (productKey: "body_shop" | "garage" = "body_shop") => {
    const v = await visit();
    return (await db.transaction((tx) => checkInVehicle(tx, ctx, { ...v, productKey }))).id;
  };
  const LINES = [labour("Paint", 5000_00, "bonnet"), labour("Paint", 3000_00, "roof"), labour("Dent repair", 2000_00, "roof")];
  /** A claim whose estimate is with the insurer. */
  const ready = async (kind: "cashless" | "reimbursement" = "cashless", lines = LINES) => {
    const jobId = await bodyJob();
    const c = await addClaim(jobId, kind);
    const e = await db.transaction((tx) => createEstimate(tx, ctx, jobId, draft(lines), true));
    return { id: c.id, jobId, estimateId: e.id };
  };
  const linesOf = (estimateId: string) => db.select().from(schema.estimateLine).where(eq(schema.estimateLine.estimateId, estimateId)).orderBy(asc(schema.estimateLine.sortOrder));
  const decidedOf = (claimId: string) => db.select().from(schema.claimLine).where(eq(schema.claimLine.claimId, claimId)).orderBy(asc(schema.claimLine.sortOrder));
  /** The insurer's answer, one amount a line, as the web records it. */
  const decide = async (claimId: string, estimateId: string, amounts: number[]) => {
    const rows = (await linesOf(estimateId)).map((l, sortOrder) => ({ garageId: ctx.garage.id, claimId, lineRef: l.lineRef!, description: l.description, panel: l.panel, bodyAction: l.bodyAction, quantity: l.quantity, unitPrice: l.unitPrice, taxableAmount: l.taxableAmount, approved: amounts[sortOrder]!, sortOrder }));
    await db.delete(schema.claimLine).where(eq(schema.claimLine.claimId, claimId));
    await db.insert(schema.claimLine).values(rows);
    await db.update(schema.insuranceClaim).set({ status: decisionStatus(rows), decidedAt: new Date(), decidedBy: userId }).where(eq(schema.insuranceClaim.id, claimId));
  };
  const revise = (estimateId: string, lines: EstimateLineDraft[], discount = "") => db.transaction((tx) => updateEstimate(tx, ctx, estimateId, draft(lines, discount), true));
  const approve = (estimateId: string) => db.transaction((tx) => approveEstimate(tx, ctx, estimateId));
  const card = (woId: string) => db.select().from(schema.workOrderLine).where(eq(schema.workOrderLine.workOrderId, woId)).orderBy(asc(schema.workOrderLine.sortOrder));

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Advisor", email: `${userId}@example.test` });
    const make = async (code: string) => {
      const [g] = await db.insert(schema.garage).values({ code: `${code}${stamp}`, name: "Body Works", status: "active" }).returning({ id: schema.garage.id });
      garages.push(g!.id);
      const [b] = await db.insert(schema.branch).values({ garageId: g!.id, code: "MAIN", name: "Main", isPrimary: true }).returning({ id: schema.branch.id });
      const [s] = await db.insert(schema.staff).values({ garageId: g!.id, employeeCode: `E-${code}`, name: "Advisor" }).returning({ id: schema.staff.id });
      return {
        user: { id: userId, name: "Advisor", email: `${userId}@example.test` },
        garage: { id: g!.id, name: "Body Works", code: `${code}${stamp}`, status: "active" },
        staff: { id: s!.id, name: "Advisor", roleKey: "garage_admin", roleName: "Garage Admin" },
        branches: [{ id: b!.id, name: "Main", code: "MAIN", isPrimary: true, products: ["garage", "body_shop"] }],
      } as unknown as typeof ctx;
    };
    ctx = await make("DC");
    partId = (await db.insert(schema.part).values({ garageId: ctx.garage.id, partNumber: "BMP-1", name: "Bumper clip", sellingPrice: 100_00, taxRate: 1800 }).returning({ id: schema.part.id }))[0]!.id;
    insurerId = (await db.insert(schema.insurer).values({ name: `DA ${stamp}` }).returning({ id: schema.insurer.id }))[0]!.id;
  });
  afterAll(async () => {
    for (const g of garages) {
      for (const t of [schema.purchaseOrder, schema.invoice, schema.job, schema.vehicle, schema.customer] as const) await db.delete(t).where(eq(t.garageId, g));
      await db.delete(schema.garage).where(eq(schema.garage.id, g));
    }
    await db.delete(schema.insurer).where(eq(schema.insurer.id, insurerId));
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
  });

  it("holds a cashless repair until the insurer decides, then opens the job card with its panels", async () => {
    const c = await ready();
    await expect(approve(c.estimateId)).rejects.toThrow(/hasn't decided cashless claim/);
    expect(await db.$count(schema.workOrder, eq(schema.workOrder.jobId, c.jobId))).toBe(0);
    await decide(c.id, c.estimateId, [5000_00, 1500_00, 0]);
    const { workOrder } = await approve(c.estimateId);
    const refs = (await linesOf(c.estimateId)).map((l) => l.lineRef);
    expect((await card(workOrder.id)).map((l) => [l.description, l.panel, l.lineRef])).toEqual([["Paint", "bonnet", refs[0]], ["Paint", "roof", refs[1]], ["Dent repair", "roof", refs[2]]]);
  });

  it("keeps approvals through a revised estimate on lines that didn't change", async () => {
    const c = await ready();
    await decide(c.id, c.estimateId, [5000_00, 1500_00, 2000_00]);
    const before = await linesOf(c.estimateId);
    const v2 = await revise(c.estimateId, [labour("Alignment", 800_00), LINES[2]!, labour("Paint", 3500_00, "roof"), LINES[0]!]);
    const after = await linesOf(v2.id);
    expect(after.map((l) => l.lineRef)).toEqual([expect.any(String), before[2]!.lineRef, before[1]!.lineRef, before[0]!.lineRef]);
    const decided = await decidedOf(c.id);
    expect(after.map((l) => standingApproval(l, decided))).toEqual([null, 2000_00, null, 5000_00]); // new, same, dearer, same
    expect(decisionTotals(after, decided)).toMatchObject({ total: 11300_00, approved: 7000_00, waiting: [{ description: "Alignment" }, { panel: "roof" }] });
    // Saving the same lines again, with a discount this time, changes what the insurer saw.
    const v3 = await revise(v2.id, [LINES[2]!, LINES[0]!], "700");
    expect((await linesOf(v3.id)).map((l) => standingApproval(l, decided))).toEqual([null, null]);
  });

  it("brings a revision to the job card line by line, even with the same work on two panels", async () => {
    const c = await ready("cashless", [labour("Paint", 1000_00, "bonnet"), labour("Paint", 2000_00, "roof")]);
    await decide(c.id, c.estimateId, [1000_00, 2000_00]);
    const { workOrder } = await approve(c.estimateId);
    const v2 = await revise(c.estimateId, [labour("Paint", 1500_00, "bonnet"), labour("Paint", 2000_00, "roof"), labour("Paint", 700_00, "boot")]);
    await approve(v2.id);
    expect((await card(workOrder.id)).map((l) => [l.panel, l.unitPrice])).toEqual([["bonnet", 1500_00], ["roof", 2000_00], ["boot", 700_00]]);
    // Correcting a panel moves the line; it doesn't make a second one.
    const v3 = await revise(v2.id, [labour("Paint", 1500_00, "grille"), labour("Paint", 2000_00, "roof")]);
    await approve(v3.id);
    expect((await card(workOrder.id)).map((l) => [l.panel, l.unitPrice])).toEqual([["grille", 1500_00], ["roof", 2000_00]]);
  });

  it("takes over lines of a card that was open before the estimate, and holds the finish instead", async () => {
    const jobId = await bodyJob();
    const wo = await db.transaction((tx) => createWorkOrder(tx, ctx, { jobId, source: "manual", tasks: [], lines: [{ kind: "part", partId, description: "Bumper clip", quantity: "2", unitPrice: 100_00, taxRate: 1800 }, { kind: "labour", description: "Paint", quantity: "1", unitPrice: 900_00, taxRate: 1800 }] }));
    const claim = await addClaim(jobId);
    await db.transaction((tx) => startWorkOrder(tx, ctx, wo.id));
    const clip = labour("Bumper clip", 100_00, "front_bumper", { kind: "part", partId, quantity: "2" });
    const e = await db.transaction((tx) => createEstimate(tx, ctx, jobId, draft([clip, labour("Paint", 900_00, "bonnet"), labour("Paint", 400_00, "roof")]), true));
    await approve(e.id);
    const lines = await card(wo.id);
    expect(lines.map((l) => [l.description, l.panel, l.unitPrice])).toEqual([["Bumper clip", "front_bumper", 100_00], ["Paint", "bonnet", 900_00], ["Paint", "roof", 400_00]]);
    expect(lines.every((l) => l.lineRef)).toBe(true);
    await db.update(schema.workOrderTask).set({ status: "done" }).where(eq(schema.workOrderTask.workOrderId, wo.id));
    for (const qc of [true, false]) await expect(db.transaction((tx) => completeWork(tx, ctx, wo.id, { qc }))).rejects.toThrow(/hasn't decided cashless claim/);
    // The customer decides to pay: nothing waits any more.
    await db.update(schema.insuranceClaim).set({ kind: "reimbursement" }).where(eq(schema.insuranceClaim.id, claim.id));
    await db.transaction((tx) => completeWork(tx, ctx, wo.id, { qc: false }));
    const billed = await db.select({ description: schema.invoiceLine.description }).from(schema.invoiceLine).innerJoin(schema.invoice, eq(schema.invoice.id, schema.invoiceLine.invoiceId)).where(eq(schema.invoice.jobId, jobId)).orderBy(asc(schema.invoiceLine.sortOrder));
    expect(billed.map((l) => l.description)).toEqual(["Bumper clip (Front Bumper)", "Paint (Bonnet)", "Paint (Roof)"]);
  });

  const clip = (panel: EstimateLineDraft["panel"], quantity = "1", unitPrice = 100_00) => labour("Bumper clip", unitPrice, panel, { kind: "part", partId, quantity });
  /** A body job with no claim, its estimate approved. */
  const approvedJob = async (lines: EstimateLineDraft[]) => {
    const jobId = await bodyJob();
    const e = await db.transaction((tx) => createEstimate(tx, ctx, jobId, draft(lines), true));
    return { jobId, estimateId: e.id, woId: (await approve(e.id)).workOrder.id };
  };
  const free = { kind: "part" as const, get partId() { return partId; }, description: "Bumper clip", quantity: "1", unitPrice: 0, taxRate: 1800, underWarranty: true };

  it("keeps a part added under warranty while its work is on the estimate, and never makes it the charged line", async () => {
    const a = await approvedJob([clip("front_bumper")]);
    await db.transaction((tx) => addWorkOrderLines(tx, ctx, a.woId, { lines: [free] }));
    const v2 = await revise(a.estimateId, [clip("front_bumper", "1", 120_00)]);
    await approve(v2.id);
    expect((await card(a.woId)).map((l) => [l.underWarranty, l.unitPrice])).toEqual([[false, 120_00], [true, 0]]);

    // The card came first, with the warranty line on top.
    const jobId = await bodyJob();
    const wo = await db.transaction((tx) => createWorkOrder(tx, ctx, { jobId, source: "manual", tasks: [], lines: [free, { ...free, underWarranty: false, unitPrice: 100_00 }] }));
    const e = await db.transaction((tx) => createEstimate(tx, ctx, jobId, draft([clip("rear_bumper", "1", 130_00)]), true));
    await approve(e.id);
    expect((await card(wo.id)).map((l) => [l.underWarranty, l.unitPrice, l.panel])).toEqual([[true, 0, null], [false, 130_00, "rear_bumper"]]);
  });

  it("keeps a charge added by hand while its work is on the estimate, as Garage does, and still drops lines that left it", async () => {
    const byHand = (description: string, unitPrice: number) => ({ kind: "labour" as const, description, quantity: "1", unitPrice, taxRate: 1800 });
    const a = await approvedJob([labour("Paint", 1000_00, "bonnet"), labour("Paint", 2000_00, "roof"), clip("front_bumper")]);
    await db.transaction((tx) => addWorkOrderLines(tx, ctx, a.woId, { lines: [byHand("Paint", 3000_00), { ...free, underWarranty: false, unitPrice: 90_00 }] }));
    const v2 = await revise(a.estimateId, [labour("Paint", 1500_00, "bonnet"), clip("front_bumper", "1", 120_00)]);
    await approve(v2.id);
    const kept = [["Paint", "bonnet", 1500_00], ["Bumper clip", "front_bumper", 120_00], ["Paint", null, 3000_00], ["Bumper clip", null, 90_00]];
    expect((await card(a.woId)).map((l) => [l.description, l.panel, l.unitPrice])).toEqual(kept); // the roof left the estimate

    // Approving again changes nothing. A new estimate line for that work takes the hand-added one over, so it isn't billed twice.
    const v3 = await revise(v2.id, [labour("Paint", 1500_00, "bonnet"), clip("front_bumper", "1", 120_00)]);
    await approve(v3.id);
    expect((await card(a.woId)).map((l) => [l.description, l.panel, l.unitPrice])).toEqual(kept);
    const v4 = await revise(v3.id, [labour("Paint", 1500_00, "bonnet"), labour("Paint", 2500_00, "boot"), clip("front_bumper", "1", 120_00)]);
    await approve(v4.id);
    expect((await card(a.woId)).filter((l) => l.description === "Paint").map((l) => [l.panel, l.unitPrice])).toEqual([["bonnet", 1500_00], ["boot", 2500_00]]);
    // Work that leaves the estimate altogether leaves the card with it.
    const v5 = await revise(v4.id, [labour("Paint", 1500_00, "bonnet")]);
    await approve(v5.id);
    expect((await card(a.woId)).map((l) => [l.description, l.panel])).toEqual([["Paint", "bonnet"]]);
  });

  it("doesn't bill a fitted part twice when it leaves the estimate and comes back", async () => {
    const a = await approvedJob([clip("front_bumper"), labour("Paint", 500_00, "roof")]);
    await db.update(schema.workOrderLine).set({ availability: "issued" }).where(and(eq(schema.workOrderLine.workOrderId, a.woId), eq(schema.workOrderLine.partId, partId)));
    const v2 = await revise(a.estimateId, [labour("Paint", 500_00, "roof")]);
    await approve(v2.id);
    const v3 = await revise(v2.id, [clip("front_bumper"), labour("Paint", 500_00, "roof")]);
    await approve(v3.id);
    const lines = await card(a.woId);
    expect(lines.filter((l) => l.partId)).toHaveLength(1);
    expect(lines.find((l) => l.partId)!.lineRef).toBe((await linesOf(v3.id))[0]!.lineRef);
  });

  it("reserves, orders and fits the same stocked part for two panels", async () => {
    const g = ctx.garage.id;
    const branchId = ctx.branches[0]!.id;
    await db.insert(schema.garageSetting).values({ garageId: g, key: "inventory", value: { trackQuantity: true } });
    await db.insert(schema.supplier).values({ garageId: g, name: "Spares", phone: "+919876543210", isDefault: true });
    const [lamp] = await db.insert(schema.part).values({ garageId: g, partNumber: "LMP-1", name: "Clip kit", sellingPrice: 100_00, taxRate: 1800 }).returning({ id: schema.part.id });
    const scope = { garageId: g, branchId, partId: lamp!.id, userId };
    const stock = async () => { const l = await db.transaction((tx) => readLevel(tx, scope)); return [toMilli(l.onHand) / 1000, toMilli(l.reserved) / 1000]; };
    const kit = (panel: EstimateLineDraft["panel"], quantity: string) => labour("Clip kit", 100_00, panel, { kind: "part", partId: lamp!.id, quantity });
    await db.transaction((tx) => adjustStock(tx, scope, { quantity: "3", reason: "correction" }));
    const a = await approvedJob([kit("front_bumper", "2"), kit("rear_bumper", "2")]);
    const state = async () => (await card(a.woId)).map((l) => [l.panel, toMilli(l.quantity) / 1000, toMilli(l.reservedQuantity) / 1000, l.availability]);
    expect(await state()).toEqual([["front_bumper", 2, 2, "reserved"], ["rear_bumper", 2, 1, "pending"]]);
    expect(await stock()).toEqual([3, 3]);
    const ordered = async () => (await db.select({ q: schema.purchaseOrderLine.quantityOrdered }).from(schema.purchaseOrderLine).innerJoin(schema.purchaseOrder, eq(schema.purchaseOrder.id, schema.purchaseOrderLine.purchaseOrderId)).where(eq(schema.purchaseOrder.workOrderId, a.woId))).reduce((n, r) => n + toMilli(r.q) / 1000, 0);
    const first = await ordered();
    // One panel needs less: what it gives back goes to the other, on the same card.
    const v2 = await revise(a.estimateId, [kit("front_bumper", "1"), kit("rear_bumper", "2")]);
    await approve(v2.id);
    expect((await state()).map((l) => [l[0], l[1], l[2]])).toEqual([["front_bumper", 1, 1], ["rear_bumper", 2, 2]]);
    expect(await stock()).toEqual([3, 3]);
    expect([first, await ordered()]).toEqual([4, 3]);
    // The other way round: the first panel wants more, and gets what the second gives back.
    await approve((await revise(v2.id, [kit("front_bumper", "2"), kit("rear_bumper", "1")])).id);
    expect((await state()).map((l) => [l[2], l[3]])).toEqual([[2, "reserved"], [1, "reserved"]]);
    expect(await db.transaction((tx) => issueReservedParts(tx, ctx, a.woId))).toBe(2);
    expect(await stock()).toEqual([0, 0]);
  });

  it("lets work start without the insurer when the customer pays: reimbursement, rejected, or no claim", async () => {
    const reimbursed = await ready("reimbursement");
    expect((await approve(reimbursed.estimateId)).workOrder.created).toBe(true);
    const rejected = await ready();
    await decide(rejected.id, rejected.estimateId, [0, 0, 0]);
    expect((await approve(rejected.estimateId)).workOrder.created).toBe(true);
    const removed = await ready();
    await db.delete(schema.insuranceClaim).where(eq(schema.insuranceClaim.id, removed.id));
    expect((await approve(removed.estimateId)).workOrder.created).toBe(true);
    const sentBack = await ready();
    await db.transaction((tx) => rejectEstimate(tx, ctx, sentBack.estimateId, { reason: "cost_too_high" })); // the car can always leave
  });

  it("counts an inspection without opening a job card while the insurer decides", async () => {
    const jobId = await bodyJob();
    await addClaim(jobId);
    const ins = await db.transaction((tx) => startInspection(tx, ctx, jobId, { type: "insurance_survey", inspectorStaffId: null } as never));
    const items = (await db.select().from(schema.inspectionItem).where(eq(schema.inspectionItem.inspectionId, ins.id))).map((i) => ({ ...i, result: "ok" as const, recommendedAction: null, parts: [], photos: [] }));
    const r = await db.transaction((tx) => completeInspection(tx, ctx, ins.id, items as never));
    expect(r).toMatchObject({ workOrder: null, existingWorkOrder: null, waitsForInsurer: true });
    const [j] = await db.select().from(schema.job).where(eq(schema.job.id, jobId));
    expect(j!.stage).toBe("estimate");
  });

  it("holds a card that waits for QC, whether the check passes it or QC was switched off, and lets a failed check through", async () => {
    const waiting = async () => {
      const a = await approvedJob([labour("Paint", 900_00, "bonnet")]);
      await db.transaction((tx) => startWorkOrder(tx, ctx, a.woId));
      await db.transaction((tx) => completeWork(tx, ctx, a.woId, { qc: true }));
      return { ...a, claimId: (await addClaim(a.jobId)).id };
    };
    const check = (woId: string, passed: boolean) =>
      db.transaction((tx) => submitQcCheck(tx, ctx, { workOrderId: woId, inspectorStaffId: null, items: QC_SECTIONS.flatMap((s) => s.items.map((item) => ({ section: s.key, item, passed }))) }));
    const status = async (woId: string) => (await db.select().from(schema.workOrder).where(eq(schema.workOrder.id, woId)))[0]!.status;
    const a = await waiting();
    await expect(check(a.woId, true)).rejects.toThrow(/hasn't decided cashless claim/);
    await expect(db.transaction((tx) => completeAwaitingQc(tx, ctx, a.woId, { qc: false }))).rejects.toThrow(/hasn't decided cashless claim/);
    expect(await status(a.woId)).toBe("awaiting_qc");
    expect(await db.$count(schema.qcCheck, eq(schema.qcCheck.workOrderId, a.woId))).toBe(0);
    await decide(a.claimId, a.estimateId, [900_00]);
    await check(a.woId, true);
    expect(await status(a.woId)).toBe("completed");
    const b = await waiting();
    await check(b.woId, false); // more work, so nothing is finished
    expect(await status(b.woId)).toBe("in_progress");
  });

  it("leaves Garage jobs as they were: no references, no panels", async () => {
    const jobId = await bodyJob("garage");
    const e = await db.transaction((tx) => createEstimate(tx, ctx, jobId, draft([labour("Paint", 1000_00, "bonnet")]), true));
    expect(await linesOf(e.id)).toMatchObject([{ lineRef: null, panel: null, bodyAction: null }]);
    const { workOrder } = await approve(e.id);
    expect(await card(workOrder.id)).toMatchObject([{ description: "Paint", lineRef: null, panel: null }]);
  });
});
