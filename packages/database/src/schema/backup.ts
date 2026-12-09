import { customType, index, integer, jsonb, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { pk, tstz } from "./_columns";
import { user } from "./auth";
import { garage } from "./tenancy";

/*
 * Garage backups (docs/architecture/garage-backup-and-caching.md → Part 2). Backups themselves are
 * never part of a backup and a restore never touches these tables.
 */

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/**
 * One backup of a garage's data: an encrypted, gzipped file (see apps/garage/src/server/backup/format.ts).
 * `data` holds the file while the server keeps it (the newest few per garage); `driveFileId` is set
 * once the same file is in the garage's Google Drive.
 */
export const garageBackup = pgTable(
  "garage_backup",
  {
    id: pk(),
    garageId: uuid()
      .notNull()
      .references(() => garage.id, { onDelete: "cascade" }),
    kind: text().notNull(), // manual, scheduled, pre_restore
    status: text().notNull(), // ready, failed
    format: integer().notNull(),
    schemaTag: text().notNull(), // last migration tag when the backup was taken
    rowCounts: jsonb().$type<Record<string, number>>().notNull().default({}),
    sizeBytes: integer().notNull().default(0),
    data: bytea(),
    driveFileId: text(),
    driveSyncedAt: tstz(),
    error: text(),
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    createdAt: tstz().notNull().defaultNow(),
  },
  (t) => [index("garage_backup_garage_created_idx").on(t.garageId, t.createdAt)],
);

/**
 * The garage's Google Drive link (drive.file scope). The refresh token is AES-256-GCM encrypted
 * with BACKUP_ENCRYPTION_KEY; access tokens are never stored.
 */
export const garageBackupConnection = pgTable("garage_backup_connection", {
  garageId: uuid()
    .primaryKey()
    .references(() => garage.id, { onDelete: "cascade" }),
  provider: text().notNull().default("google_drive"),
  accountEmail: text(),
  refreshTokenEnc: text().notNull(),
  folderId: text(),
  photosFolderId: text(),
  lastError: text(),
  connectedBy: text().references(() => user.id, { onDelete: "set null" }),
  connectedAt: tstz().notNull().defaultNow(),
});

/** Photos already copied to the garage's Drive, by SHA-256 of the photo URL, so each run copies only new ones. */
export const garageBackupFile = pgTable(
  "garage_backup_file",
  {
    garageId: uuid()
      .notNull()
      .references(() => garage.id, { onDelete: "cascade" }),
    urlHash: text().notNull(),
    url: text().notNull(),
    driveFileId: text().notNull(),
    sizeBytes: integer().notNull(),
    createdAt: tstz().notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.garageId, t.urlHash] })],
);
