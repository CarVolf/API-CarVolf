-- Prefix + number (November 2026): document numbers become PREFIX-0001 again, keeping each
-- running number from migration 0009. Only numbers that start with the garage's own code are
-- rewritten. The Job ID keeps its garage-code form (CVG001_0062).
--   job card JC-0062 (a second one for a visit JC-0062/2), estimate EST-, inspection INS-,
--   gate pass GP-, purchase order PO-, tax invoice INV-, payment memo PM-, receipt RCT-,
--   customer CU-, employee EMP-.

UPDATE "work_order" x SET "number" = 'JC-' || substring(x."number" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."number" LIKE g."code" || '\_%';--> statement-breakpoint
UPDATE "estimate" x SET "number" = 'EST-' || substring(x."number" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."number" LIKE g."code" || '\_%';--> statement-breakpoint
UPDATE "inspection" x SET "number" = 'INS-' || substring(x."number" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."number" LIKE g."code" || '\_%';--> statement-breakpoint
UPDATE "gate_pass" x SET "number" = 'GP-' || substring(x."number" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."number" LIKE g."code" || '\_%';--> statement-breakpoint
UPDATE "purchase_order" x SET "number" = 'PO-' || substring(x."number" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."number" LIKE g."code" || '\_%';--> statement-breakpoint
UPDATE "invoice" x SET "number" = 'INV-' || substring(x."number" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."kind" = 'tax_invoice' AND x."number" LIKE g."code" || '-%';--> statement-breakpoint
UPDATE "invoice" x SET "number" = 'PM-' || substring(x."number" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."kind" = 'payment_memo' AND x."number" LIKE g."code" || '/%';--> statement-breakpoint
UPDATE "payment" x SET "receipt_number" = 'RCT-' || substring(x."receipt_number" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."receipt_number" LIKE g."code" || '-%';--> statement-breakpoint
UPDATE "customer" x SET "code" = 'CU-' || substring(x."code" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."code" LIKE g."code" || '\_%';--> statement-breakpoint
UPDATE "staff" x SET "employee_code" = 'EMP-' || substring(x."employee_code" from length(g."code") + 2)
FROM "garage" g WHERE g."id" = x."garage_id" AND x."employee_code" LIKE g."code" || '\_%';--> statement-breakpoint

-- Job cards have their own JC series again: continue after the highest number used.
INSERT INTO "document_sequence" ("garage_id", "kind", "period", "next_value")
SELECT "garage_id", 'work_order', '', max(nullif(substring("number" from '^JC-([0-9]+)'), '')::bigint) + 1
FROM "work_order" WHERE "number" ~ '^JC-[0-9]+' GROUP BY "garage_id"
ON CONFLICT ("garage_id", "kind", "period") DO UPDATE SET "next_value" = greatest("document_sequence"."next_value", excluded."next_value");
