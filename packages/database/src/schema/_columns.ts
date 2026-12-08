import { bigint, integer, numeric, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { uuidv7 } from "../id";

/**
 * Column conventions shared by every domain table.
 * Column names are snake_cased automatically (casing: "snake_case" in db + drizzle config).
 */

/** UUIDv7 primary key, generated in the app. */
export const pk = () => uuid().primaryKey().$defaultFn(uuidv7);

/** Money in paise (₹1 = 100). Integer maths only; never floats. */
export const money = () => bigint({ mode: "number" });

/** Tax rate in basis points (18% = 1800). */
export const rateBp = () => bigint({ mode: "number" });

/** Quantities: litres and kg need decimals (3 dp). Returned as string; parse with care. */
export const qty = () => numeric({ precision: 14, scale: 3 });

export const tstz = () => timestamp({ withTimezone: true });

export const timestamps = {
  createdAt: tstz().notNull().defaultNow(),
  updatedAt: tstz()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/**
 * Optimistic concurrency for records the API lets clients edit (If-Match / ETag). An update adds
 * `where row_version = $seen` and sets `row_version = row_version + 1`; zero rows means someone else
 * saved first (409). Not updated_at: defaultNow() keeps microseconds, JS Dates only milliseconds.
 * Named row_version because estimate.version already means the document version.
 */
export const rowVersion = () => integer().notNull().default(0);

/**
 * The client's Idempotency-Key, stored on the business row inside its own transaction, so a retry
 * after a crash fails on the partial unique index instead of creating a duplicate
 * (docs/architecture/api-platform-database.md §4.1). Null for rows created on the web.
 */
export const idempotencyKey = () => text();

/** Master records are archived, never hard-deleted (history and documents point at them). */
export const softDelete = {
  deletedAt: tstz(),
};
