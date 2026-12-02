import { bigint, index, integer, jsonb, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { pk, tstz } from "./_columns";
import { user } from "./auth";
import { garage } from "./tenancy";

/*
 * Cross-cutting tables: numbering, files, audit trail, in-app notifications.
 */

/**
 * Gap-free document counters. Allocate inside the business transaction with
 *   UPDATE document_sequence SET next_value = next_value + 1
 *   WHERE garage_id = $1 AND kind = $2 AND period = $3 RETURNING next_value - 1
 * (insert the row on first use). The row lock serialises concurrent issuers and a
 * rolled-back transaction gives its number back, which GST invoice series require.
 * period: "" for lifetime series (Job ID), "2026-27" for financial-year series.
 */
export const documentSequence = pgTable(
  "document_sequence",
  {
    garageId: uuid()
      .notNull()
      .references(() => garage.id, { onDelete: "cascade" }),
    kind: text().notNull(), // job, inspection, estimate, work_order, invoice, payment_memo, receipt, gate_pass, purchase_order, customer, employee
    period: text().notNull().default(""),
    nextValue: bigint({ mode: "number" }).notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.garageId, t.kind, t.period] })],
);

/** Files in object storage (S3/R2). Rows hold metadata only, never file bytes. */
export const attachment = pgTable(
  "attachment",
  {
    id: pk(),
    garageId: uuid().references(() => garage.id, { onDelete: "cascade" }), // null = platform asset
    ownerType: text().notNull(), // inspection_item, job, vehicle, customer, staff, supplier, garage
    ownerId: uuid().notNull(),
    purpose: text(), // photo, document, logo, signature, invoice_pdf
    storageKey: text().notNull().unique(),
    fileName: text().notNull(),
    contentType: text().notNull(),
    sizeBytes: integer().notNull(),
    uploadedBy: text().references(() => user.id, { onDelete: "set null" }),
    createdAt: tstz().notNull().defaultNow(),
  },
  (t) => [index("attachment_owner_idx").on(t.ownerType, t.ownerId)],
);

/**
 * Who did what, with before/after values. Append-only; written by the DAL for create,
 * update, approve, void, delete and export on audited entities. Partition by month
 * (created_at) once volume warrants it.
 */
export const activityLog = pgTable(
  "activity_log",
  {
    id: pk(),
    garageId: uuid().references(() => garage.id, { onDelete: "cascade" }), // null = platform action
    actorId: text().references(() => user.id, { onDelete: "set null" }),
    actorLabel: text(), // name/role snapshot
    action: text().notNull(), // create, update, delete, approve, void, export, login, impersonate…
    entityType: text().notNull(),
    entityId: text(),
    summary: text(),
    before: jsonb(),
    after: jsonb(),
    ip: text(),
    userAgent: text(),
    createdAt: tstz().notNull().defaultNow(),
  },
  (t) => [
    index("activity_log_garage_created_idx").on(t.garageId, t.createdAt),
    index("activity_log_entity_idx").on(t.entityType, t.entityId, t.createdAt),
  ],
);

export const notification = pgTable(
  "notification",
  {
    id: pk(),
    garageId: uuid()
      .notNull()
      .references(() => garage.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text().notNull(), // vehicle_checked_in, sent_to_qc, invoice_raised, payment_received, low_stock…
    severity: text().notNull().default("info"), // info, warning, critical
    title: text().notNull(),
    body: text(),
    entityType: text(),
    entityId: uuid(),
    readAt: tstz(),
    resolvedAt: tstz(),
    createdAt: tstz().notNull().defaultNow(),
  },
  (t) => [
    index("notification_user_unread_idx").on(t.userId, t.readAt, t.createdAt),
    // The bell feed: one person's latest items in a garage.
    index("notification_user_garage_created_idx").on(t.userId, t.garageId, t.createdAt, t.id),
  ],
);

/**
 * Authentication and session events for both apps (G6, docs/security/rbac-permission-matrix.md):
 * sign-in and its failures, sign-out, revoked sessions, password changes. Written by each app's
 * src/server/auth/security-events.ts. Never holds passwords, tokens, cookies or raw email
 * addresses: an attempt on an unknown address keeps only a hash, and the IP is cut to its network
 * (/24 for IPv4, /48 for IPv6). Kept apart from activity_log, which is per garage and shown in-app.
 */
export const securityEvent = pgTable(
  "security_event",
  {
    id: pk(),
    /** sign_in, sign_in_failed, sign_in_refused, sign_in_throttled, sign_out, session_revoked, password_changed */
    event: text().notNull(),
    /** garage, console or local: the app it happened in. */
    app: text().notNull(),
    userId: text().references(() => user.id, { onDelete: "set null" }),
    /** Who caused it when it wasn't the person themselves (an admin revoking sessions). */
    actorId: text().references(() => user.id, { onDelete: "set null" }),
    /** Hash of the email typed, for attempts that matched no account. */
    emailHash: text(),
    ipPrefix: text(),
    userAgent: text(),
    /** Small, non-secret facts: reason, sessions ended, refusal kind. */
    detail: jsonb().$type<Record<string, unknown>>(),
    createdAt: tstz().notNull().defaultNow(),
  },
  (t) => [
    index("security_event_user_created_idx").on(t.userId, t.createdAt),
    index("security_event_created_idx").on(t.createdAt),
  ],
);
