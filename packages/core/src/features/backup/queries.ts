import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { garageBackup, garageBackupConnection, garageBackupFile } from "@bms-carvolf/database/schema";
import { backupsEnabled, googleDriveEnabled } from "../../env";
import { db } from "../../server/db";
import { getSchedule, type Frequency } from "../../server/backup/service";

/*
 * Settings → Backups data. The caller has passed requireModule("settings") and checked the
 * settings:settings right; everything here is filtered by the garage id.
 */

export type BackupRow = {
  id: string;
  kind: "manual" | "scheduled" | "pre_restore";
  status: "ready" | "failed";
  createdAt: Date;
  sizeBytes: number;
  records: number;
  onServer: boolean;
  inDrive: boolean;
  error: string | null;
};

export type BackupsData = {
  enabled: boolean;
  driveAvailable: boolean;
  schedule: Frequency;
  drive: { email: string | null; connectedAt: Date; lastError: string | null; photos: number } | null;
  backups: BackupRow[];
};

export async function getBackupsData(garageId: string): Promise<BackupsData> {
  const [schedule, [conn], rows, [photos]] = await Promise.all([
    getSchedule(garageId),
    db
      .select({ email: garageBackupConnection.accountEmail, connectedAt: garageBackupConnection.connectedAt, lastError: garageBackupConnection.lastError })
      .from(garageBackupConnection)
      .where(eq(garageBackupConnection.garageId, garageId)),
    db
      .select({
        id: garageBackup.id,
        kind: garageBackup.kind,
        status: garageBackup.status,
        createdAt: garageBackup.createdAt,
        sizeBytes: garageBackup.sizeBytes,
        rowCounts: garageBackup.rowCounts,
        onServer: sql<boolean>`${garageBackup.data} is not null`,
        driveFileId: garageBackup.driveFileId,
        error: garageBackup.error,
      })
      .from(garageBackup)
      .where(eq(garageBackup.garageId, garageId))
      .orderBy(desc(garageBackup.createdAt))
      .limit(30),
    db.select({ n: sql<number>`count(*)::int` }).from(garageBackupFile).where(eq(garageBackupFile.garageId, garageId)),
  ]);
  return {
    enabled: backupsEnabled(),
    driveAvailable: googleDriveEnabled(),
    schedule,
    drive: conn ? { email: conn.email, connectedAt: conn.connectedAt, lastError: conn.lastError, photos: photos?.n ?? 0 } : null,
    backups: rows.map((r) => ({
      id: r.id,
      kind: r.kind as BackupRow["kind"],
      status: r.status as BackupRow["status"],
      createdAt: r.createdAt,
      sizeBytes: r.sizeBytes,
      records: Object.values(r.rowCounts ?? {}).reduce((a, b) => a + b, 0),
      onServer: r.onServer,
      inDrive: Boolean(r.driveFileId),
      error: r.error,
    })),
  };
}
