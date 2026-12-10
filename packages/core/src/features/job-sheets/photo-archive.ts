import "server-only";
import { and, eq, inArray, isNotNull, lt, notLike, sql } from "drizzle-orm";
import { db } from "../../server/db";
import { garage, workOrder, workOrderInspectionPoint } from "@bms-carvolf/database/schema";
import { copyPublicImage, deletePublicImage } from "../../server/storage";

/*
 * Inspection photos stay in the live folder (garages/<garage id>/inspection/) for 30 days after
 * the job card is completed, then move to the backup folder:
 *
 *   backup/<garage code>/inspection/<year>/<month>/<job card number>/<photo file>
 *
 * The year and month are when the job card was completed (India time). Each photo is copied
 * first, the point is pointed at the copy, and only then is the original deleted, so a failure
 * part way leaves the photo where it was. Job cards show and print the photo from either folder.
 * Run daily by the cron route /api/cron/archive-inspection-photos.
 */

export const ARCHIVE_AFTER_DAYS = 30;
export const BACKUP_ROOT = "backup";
const BATCH = 200;

export function backupFolder(garageCode: string, completedAt: Date, jobCardNumber: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).formatToParts(completedAt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const clean = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, "-");
  return `${BACKUP_ROOT}/${clean(garageCode)}/inspection/${get("year")}/${get("month")}/${clean(jobCardNumber)}`;
}

export type ArchiveResult = { moved: number; failed: number; remaining: boolean };

export async function archiveInspectionPhotos(now = new Date()): Promise<ArchiveResult> {
  const cutoff = new Date(now.getTime() - ARCHIVE_AFTER_DAYS * 864e5);
  // tenant-scope: a platform job across every garage; each row carries its own garage id and code.
  const due = await db
    .select({
      id: workOrderInspectionPoint.id,
      garageId: workOrderInspectionPoint.garageId,
      photoUrl: workOrderInspectionPoint.photoUrl,
      garageCode: garage.code,
      number: workOrder.number,
      completedAt: workOrder.completedAt,
    })
    .from(workOrderInspectionPoint)
    .innerJoin(workOrder, and(eq(workOrder.id, workOrderInspectionPoint.workOrderId), eq(workOrder.garageId, workOrderInspectionPoint.garageId)))
    .innerJoin(garage, eq(garage.id, workOrderInspectionPoint.garageId))
    .where(
      and(
        isNotNull(workOrderInspectionPoint.photoUrl),
        notLike(workOrderInspectionPoint.photoUrl, `%/${BACKUP_ROOT}/%`),
        inArray(workOrder.status, ["completed", "delivered"]),
        isNotNull(workOrder.completedAt),
        lt(workOrder.completedAt, cutoff),
      ),
    )
    .orderBy(workOrder.completedAt)
    .limit(BATCH + 1);

  let moved = 0;
  let failed = 0;
  for (const p of due.slice(0, BATCH)) {
    const from = p.photoUrl!;
    let to: string | null = null;
    try {
      to = await copyPublicImage(from, backupFolder(p.garageCode, p.completedAt!, p.number));
      // Only if the point still has the photo we copied (it may have been removed meanwhile).
      const updated = await db
        .update(workOrderInspectionPoint)
        .set({ photoUrl: to, updatedAt: sql`now()` })
        .where(and(eq(workOrderInspectionPoint.id, p.id), eq(workOrderInspectionPoint.garageId, p.garageId), eq(workOrderInspectionPoint.photoUrl, from)))
        .returning({ id: workOrderInspectionPoint.id });
      if (updated.length) {
        await deletePublicImage(from);
        moved++;
      } else {
        await deletePublicImage(to);
      }
    } catch (err) {
      failed++;
      console.error(`[photo-archive] couldn't move the photo of inspection point ${p.id}`, err);
    }
  }
  return { moved, failed, remaining: due.length > BATCH };
}
