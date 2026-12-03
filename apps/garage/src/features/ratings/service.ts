import "server-only";
import { randomBytes } from "node:crypto";
import { and, avg, count, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { customer, garage, job, jobRating, vehicle } from "@bms-carvolf/database/schema";
import { garageAppUrl } from "@/env";
import { getBrandAssets } from "@/features/platform/branding/queries";
import { maskRegistration } from "./schemas";
import { notify } from "@/features/notifications/notify";

/*
 * Customer ratings of completed visits. The garage shares a link (WhatsApp or a QR); the link's
 * random token is the only key, and the customer confirms the last 4 digits of the mobile on the
 * visit before the one rating per visit is saved.
 */

const STAGES_TO_RATE = ["ready_for_delivery", "delivered"] as const;

export const ratingUrl = (token: string) => new URL(`/r/${token}`, garageAppUrl()).toString();

/** A shared link takes a rating for 1 day (user decision, 3 Dec 2026; finding F-18). */
export const RATING_LINK_HOURS = 24;
/** Wrong mobile-number answers before the link stops accepting any (re-share to get a new one). */
export const RATING_MAX_WRONG = 10;

const newToken = () => randomBytes(18).toString("base64url");
const newExpiry = sql`now() + make_interval(hours => ${RATING_LINK_HOURS})`;
/** Expired or locked, by the database clock. Null expiry (links made before expiry existed) counts as expired. */
const linkDead = sql<boolean>`(coalesce(${jobRating.expiresAt} <= now(), true) or ${jobRating.wrongAttempts} >= ${RATING_MAX_WRONG})`;

/** The visit's rating link, made on first use. Null if the visit isn't this garage's or isn't done. */
export async function ratingLinkFor(garageId: string, jobId: string) {
  const [j] = await db
    .select({ id: job.id, stage: job.stage, branchId: job.branchId, jobNumber: job.jobNumber, customerName: customer.name, phone: customer.phone, whatsapp: customer.whatsapp, email: customer.email, make: vehicle.make, model: vehicle.model, reg: vehicle.registrationNo })
    .from(job)
    .innerJoin(customer, eq(customer.id, job.customerId))
    .leftJoin(vehicle, eq(vehicle.id, job.vehicleId))
    .where(and(eq(job.id, jobId), eq(job.garageId, garageId)));
  if (!j || !(STAGES_TO_RATE as readonly string[]).includes(j.stage)) return null;
  const made = await db
    .insert(jobRating)
    .values({ garageId, jobId, token: newToken(), expiresAt: newExpiry })
    .onConflictDoNothing({ target: jobRating.jobId })
    .returning({ id: jobRating.id });
  // Sharing again after the link expired or locked: a new token and a new day, never the old link.
  await db
    .update(jobRating)
    .set({ token: newToken(), expiresAt: newExpiry, wrongAttempts: 0, updatedAt: new Date() })
    .where(and(eq(jobRating.jobId, jobId), eq(jobRating.garageId, garageId), isNull(jobRating.submittedAt), linkDead));
  const [r] = await db.select({ id: jobRating.id, token: jobRating.token, submittedAt: jobRating.submittedAt }).from(jobRating).where(and(eq(jobRating.jobId, jobId), eq(jobRating.garageId, garageId)));
  return { id: r!.id, created: made.length > 0, url: ratingUrl(r!.token), submitted: Boolean(r!.submittedAt), job: j };
}

/** What the public rating page shows. Nothing about money or the customer beyond their first name. */
export async function ratingPage(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const [r] = await db
    .select({
      submittedAt: jobRating.submittedAt,
      dead: linkDead,
      serviceRating: jobRating.serviceRating,
      garageRating: jobRating.garageRating,
      garageName: garage.name,
      logoKey: garage.logoKey,
      jobNumber: job.jobNumber,
      closedAt: job.closedAt,
      checkedInAt: job.checkedInAt,
      customerName: customer.name,
      make: vehicle.make,
      model: vehicle.model,
      reg: vehicle.registrationNo,
    })
    .from(jobRating)
    .innerJoin(job, eq(job.id, jobRating.jobId))
    .innerJoin(garage, eq(garage.id, jobRating.garageId))
    .innerJoin(customer, eq(customer.id, job.customerId))
    .leftJoin(vehicle, eq(vehicle.id, job.vehicleId))
    .where(and(eq(jobRating.token, token), isNull(garage.deletedAt))); // tenant-scope: public page; the token is the key
  if (!r) return null;
  const brand = await getBrandAssets();
  return {
    garageName: r.garageName,
    icon: r.logoKey ?? brand.garageIcon ?? "/brand/carvolf-logo.svg",
    jobNumber: r.jobNumber,
    date: r.closedAt ?? r.checkedInAt,
    firstName: r.customerName.split(/\s+/)[0] ?? r.customerName,
    vehicle: r.reg ? `${[r.make, r.model].filter(Boolean).join(" ")} · ${maskRegistration(r.reg)}` : null,
    submitted: r.submittedAt ? { service: r.serviceRating!, garage: r.garageRating! } : null,
    /** Expired or locked: the page says so and shows no form. */
    closed: !r.submittedAt && Boolean(r.dead),
  };
}

export type SaveRatingResult = "saved" | "not_found" | "already" | "closed" | "wrong_phone";

/** Save the one rating for the visit if the mobile's last 4 digits match. */
export async function saveRating(token: string, v: { phoneLast4: string; serviceRating: number; garageRating: number; comment: string | null }): Promise<SaveRatingResult> {
  return db.transaction(async (tx) => {
    const [r] = await tx
      .select({
        id: jobRating.id,
        submittedAt: jobRating.submittedAt,
        dead: linkDead,
        phone: customer.phone,
        whatsapp: customer.whatsapp,
        garageId: job.garageId,
        jobId: job.id,
        jobNumber: job.jobNumber,
        branchId: job.branchId,
        customerName: customer.name,
      })
      .from(jobRating)
      .innerJoin(job, eq(job.id, jobRating.jobId))
      .innerJoin(customer, eq(customer.id, job.customerId))
      .innerJoin(garage, eq(garage.id, jobRating.garageId))
      .where(and(eq(jobRating.token, token), isNull(garage.deletedAt))) // tenant-scope: public action; the token is the key
      .for("update", { of: jobRating });
    if (!r) return "not_found";
    if (r.submittedAt) return "already";
    if (r.dead) return "closed";
    const ends = [r.phone, r.whatsapp].filter((p): p is string => Boolean(p)).map((p) => p.replace(/\D/g, "").slice(-4));
    if (!ends.includes(v.phoneLast4)) {
      // Counted under the row lock, so parallel guesses can't skip the limit.
      await tx.update(jobRating).set({ wrongAttempts: sql`${jobRating.wrongAttempts} + 1` }).where(eq(jobRating.id, r.id)); // tenant-scope: the row found by its token above
      return "wrong_phone";
    }
    await tx
      .update(jobRating)
      .set({ serviceRating: v.serviceRating, garageRating: v.garageRating, comment: v.comment, submittedAt: new Date(), updatedAt: new Date() })
      .where(eq(jobRating.id, r.id)); // tenant-scope: the row found by its token above
    // No signed-in person: the customer rated from their link, so nobody is skipped.
    const low = Math.min(v.serviceRating, v.garageRating) <= 2;
    await notify(tx, { user: null, garage: { id: r.garageId } }, {
      event: "rating_received",
      module: "completed",
      branchId: r.branchId,
      severity: low ? "warning" : "info",
      title: `${r.customerName} rated ${r.jobNumber}: ${v.serviceRating}★ service, ${v.garageRating}★ garage`,
      body: v.comment ? `“${v.comment.slice(0, 140)}${v.comment.length > 140 ? "…" : ""}”` : null,
      entityType: "job",
      entityId: r.jobId,
    });
    return "saved";
  });
}

/** Average garage rating and count since a date (null = all time), for the Garage Profile. */
export async function garageRatingStats(garageId: string, since: Date | null) {
  const [r] = await db
    .select({ average: avg(jobRating.garageRating), n: count() })
    .from(jobRating)
    .where(and(eq(jobRating.garageId, garageId), isNotNull(jobRating.submittedAt), since ? gte(jobRating.submittedAt, since) : sql`true`));
  return { average: r?.average ? Number(r.average) : null, count: r?.n ?? 0 };
}
