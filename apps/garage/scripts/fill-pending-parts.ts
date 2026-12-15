/**
 * One-off repair: reserve stock that is already on the shelf for part lines still marked Pending.
 *
 * Until this fix, a pending line was only retried when a purchase order was received. Stock that
 * came in any other way (Part In, a manual stock add, a voided counter sale) or was freed by
 * another job card left the line Pending even though the part was in stock. New stock now fills
 * waiting lines as it arrives; this script catches up the lines that were already stuck.
 *
 * Without --apply it only lists what it would do (no writes). With --apply each open job card is
 * retried in its own transaction, oldest first, exactly as a PO receipt would, and the visit's
 * timeline notes it under the given actor. Run it from a trusted machine:
 *
 *   DATABASE_URL=<direct url> npx tsx --conditions=react-server scripts/fill-pending-parts.ts
 *   DATABASE_URL=<direct url> npx tsx --conditions=react-server scripts/fill-pending-parts.ts --apply --actor owner@example.com
 */
import { parseArgs } from "node:util";

const { values: args } = parseArgs({ options: { apply: { type: "boolean", default: false }, actor: { type: "string" } } });

async function main() {
  const { and, asc, eq, inArray, sql } = await import("drizzle-orm");
  const { db } = await import("@bms-carvolf/core/server/db");
  const s = await import("@bms-carvolf/database/schema");
  const { OPEN_WO_STATUSES, fillWaitingSheets } = await import("@bms-carvolf/core/features/job-sheets/service");

  // Open job cards with pending lines, and how much of each shortfall is now on the shelf.
  const rows = await db
    .select({
      id: s.workOrder.id,
      number: s.workOrder.number,
      jobId: s.workOrder.jobId,
      garageId: s.workOrder.garageId,
      part: s.part.name,
      short: sql<string>`(${s.workOrderLine.quantity} - ${s.workOrderLine.reservedQuantity})::text`,
      free: sql<string>`greatest(coalesce(${s.stockLevel.onHand} - ${s.stockLevel.reserved}, 0), 0)::text`,
    })
    .from(s.workOrderLine)
    .innerJoin(s.workOrder, eq(s.workOrder.id, s.workOrderLine.workOrderId))
    .innerJoin(s.job, eq(s.job.id, s.workOrder.jobId))
    .innerJoin(s.part, eq(s.part.id, s.workOrderLine.partId))
    .leftJoin(s.stockLevel, and(eq(s.stockLevel.partId, s.workOrderLine.partId), eq(s.stockLevel.branchId, s.job.branchId)))
    .where(and(eq(s.workOrderLine.availability, "pending"), inArray(s.workOrder.status, OPEN_WO_STATUSES)))
    .orderBy(asc(s.workOrder.createdAt), asc(s.workOrder.id));

  if (rows.length === 0) {
    console.log("No open job card has a pending part. Nothing to do.");
    return;
  }
  for (const r of rows) console.log(`${r.number}: ${r.part}, ${r.short} short, ${r.free} free on the shelf`);

  if (!args.apply) {
    console.log(`\n${rows.length} pending line(s). Dry run: nothing changed. Re-run with --apply --actor <email> to reserve what's on the shelf.`);
    return;
  }
  if (!args.actor) throw new Error("--apply needs --actor <email>: the person the job card timelines credit.");
  const [actor] = await db.select({ id: s.user.id, name: s.user.name, email: s.user.email }).from(s.user).where(eq(s.user.email, args.actor.toLowerCase()));
  if (!actor) throw new Error(`No user with email ${args.actor}.`);

  const sheets = [...new Map(rows.map((r) => [r.id, r])).values()];
  let filled = 0;
  for (const sh of sheets) {
    const ctx = { user: actor, garage: { id: sh.garageId }, staff: null } as unknown as Parameters<typeof fillWaitingSheets>[1];
    const n = await db.transaction((tx) => fillWaitingSheets(tx, ctx, [sh], "stock already on the shelf was matched"));
    if (n) console.log(`${sh.number}: ${n} line(s) reserved`);
    filled += n;
  }
  console.log(`\nDone: ${filled} pending line(s) now reserved across ${sheets.length} job card(s).`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
