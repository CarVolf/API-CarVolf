-- Standard document numbering (November 2026).
-- 1. A service order takes its visit's Job ID (e.g. CVG001_0045); a second one for the same
--    visit gets /2, /3…
-- 2. Every other series is rewritten to garage code + running number, in its original order:
--    tax invoice and receipt CVG001-0001 (GST: no "_"), payment memo CVG001/0001; estimate,
--    inspection, gate pass, purchase order, customer and employee codes CVG001_0001.
-- 3. Counters (period '') continue after the rewritten numbers.
-- Each table is first moved to a temporary unique value so old and new numbers never clash.

-- ---------- 1. Service orders ----------
UPDATE "work_order" SET "number" = 'tmp-' || "id";--> statement-breakpoint
WITH r AS (
  SELECT w."id", j."job_number", row_number() OVER (PARTITION BY w."job_id" ORDER BY w."created_at", w."id") AS rn
  FROM "work_order" w JOIN "job" j ON j."id" = w."job_id"
)
UPDATE "work_order" w SET "number" = CASE WHEN r.rn = 1 THEN r."job_number" ELSE r."job_number" || '/' || r.rn END
FROM r WHERE r."id" = w."id";--> statement-breakpoint

-- Inspections, estimates and gate passes keep their own running series (below).

-- ---------- 2. Running series ----------
-- Order: older-format numbers first in their numeric order, then any already in the new format.
CREATE TEMP TABLE "cvid_invoice" AS
SELECT i."id", i."kind", gr."code", row_number() OVER (
  PARTITION BY i."garage_id", i."kind"
  ORDER BY (i."number" LIKE gr."code" || '%'), nullif(regexp_replace(i."number", '^.*[^0-9]', ''), '')::bigint, i."issued_at", i."created_at"
) AS n
FROM "invoice" i JOIN "garage" gr ON gr."id" = i."garage_id" WHERE i."number" IS NOT NULL;--> statement-breakpoint
UPDATE "invoice" i SET "number" = 'tmp-' || i."id" FROM "cvid_invoice" c WHERE c."id" = i."id";--> statement-breakpoint
UPDATE "invoice" i SET "number" = c."code" || CASE WHEN c."kind" = 'payment_memo' THEN '/' ELSE '-' END || lpad(c.n::text, 4, '0')
FROM "cvid_invoice" c WHERE c."id" = i."id";--> statement-breakpoint

CREATE TEMP TABLE "cvid_receipt" AS
SELECT p."id", gr."code", row_number() OVER (
  PARTITION BY p."garage_id"
  ORDER BY (p."receipt_number" LIKE gr."code" || '%'), nullif(regexp_replace(p."receipt_number", '^.*[^0-9]', ''), '')::bigint, p."received_at", p."created_at"
) AS n
FROM "payment" p JOIN "garage" gr ON gr."id" = p."garage_id";--> statement-breakpoint
UPDATE "payment" p SET "receipt_number" = 'tmp-' || p."id" FROM "cvid_receipt" c WHERE c."id" = p."id";--> statement-breakpoint
UPDATE "payment" p SET "receipt_number" = c."code" || '-' || lpad(c.n::text, 4, '0') FROM "cvid_receipt" c WHERE c."id" = p."id";--> statement-breakpoint

CREATE TEMP TABLE "cvid_inspection" AS
SELECT x."id", gr."code", row_number() OVER (
  PARTITION BY x."garage_id"
  ORDER BY (x."number" LIKE gr."code" || '%'), nullif(regexp_replace(x."number", '^.*[^0-9]', ''), '')::bigint, x."created_at"
) AS n
FROM "inspection" x JOIN "garage" gr ON gr."id" = x."garage_id";--> statement-breakpoint
UPDATE "inspection" x SET "number" = 'tmp-' || x."id" FROM "cvid_inspection" c WHERE c."id" = x."id";--> statement-breakpoint
UPDATE "inspection" x SET "number" = c."code" || '_' || lpad(c.n::text, 4, '0') FROM "cvid_inspection" c WHERE c."id" = x."id";--> statement-breakpoint

CREATE TEMP TABLE "cvid_gate_pass" AS
SELECT x."id", gr."code", row_number() OVER (
  PARTITION BY x."garage_id"
  ORDER BY (x."number" LIKE gr."code" || '%'), nullif(regexp_replace(x."number", '^.*[^0-9]', ''), '')::bigint, x."created_at"
) AS n
FROM "gate_pass" x JOIN "garage" gr ON gr."id" = x."garage_id";--> statement-breakpoint
UPDATE "gate_pass" x SET "number" = 'tmp-' || x."id" FROM "cvid_gate_pass" c WHERE c."id" = x."id";--> statement-breakpoint
UPDATE "gate_pass" x SET "number" = c."code" || '_' || lpad(c.n::text, 4, '0') FROM "cvid_gate_pass" c WHERE c."id" = x."id";--> statement-breakpoint

-- Estimates: versions share a number, so rank the distinct numbers per garage.
CREATE TEMP TABLE "cvid_estimate" AS
SELECT e."garage_id", e."number" AS "old", gr."code", row_number() OVER (
  PARTITION BY e."garage_id"
  ORDER BY (e."number" LIKE gr."code" || '%'), nullif(regexp_replace(e."number", '^.*[^0-9]', ''), '')::bigint, min(e."created_at")
) AS n
FROM "estimate" e JOIN "garage" gr ON gr."id" = e."garage_id"
WHERE e."number" IS NOT NULL GROUP BY e."garage_id", e."number", gr."code";--> statement-breakpoint
UPDATE "estimate" e SET "number" = 'tmp-' || c.n || '-' || e."version" || '-' || e."garage_id"
FROM "cvid_estimate" c WHERE c."garage_id" = e."garage_id" AND c."old" = e."number";--> statement-breakpoint
UPDATE "estimate" e SET "number" = c."code" || '_' || lpad(c.n::text, 4, '0')
FROM "cvid_estimate" c WHERE c."garage_id" = e."garage_id" AND e."number" = 'tmp-' || c.n || '-' || e."version" || '-' || e."garage_id";--> statement-breakpoint

CREATE TEMP TABLE "cvid_po" AS
SELECT o."id", gr."code", row_number() OVER (
  PARTITION BY o."garage_id"
  ORDER BY (o."number" LIKE gr."code" || '%'), nullif(regexp_replace(o."number", '^.*[^0-9]', ''), '')::bigint, o."created_at"
) AS n
FROM "purchase_order" o JOIN "garage" gr ON gr."id" = o."garage_id";--> statement-breakpoint
UPDATE "purchase_order" o SET "number" = 'tmp-' || o."id" FROM "cvid_po" c WHERE c."id" = o."id";--> statement-breakpoint
UPDATE "purchase_order" o SET "number" = c."code" || '_' || lpad(c.n::text, 4, '0') FROM "cvid_po" c WHERE c."id" = o."id";--> statement-breakpoint

CREATE TEMP TABLE "cvid_customer" AS
SELECT cu."id", gr."code", row_number() OVER (
  PARTITION BY cu."garage_id"
  ORDER BY (cu."code" LIKE gr."code" || '%'), nullif(regexp_replace(cu."code", '^.*[^0-9]', ''), '')::bigint, cu."created_at"
) AS n
FROM "customer" cu JOIN "garage" gr ON gr."id" = cu."garage_id";--> statement-breakpoint
UPDATE "customer" cu SET "code" = 'tmp-' || cu."id" FROM "cvid_customer" c WHERE c."id" = cu."id";--> statement-breakpoint
UPDATE "customer" cu SET "code" = c."code" || '_' || lpad(c.n::text, 4, '0') FROM "cvid_customer" c WHERE c."id" = cu."id";--> statement-breakpoint

CREATE TEMP TABLE "cvid_staff" AS
SELECT s."id", gr."code", row_number() OVER (
  PARTITION BY s."garage_id"
  ORDER BY (s."employee_code" LIKE gr."code" || '%'), nullif(regexp_replace(s."employee_code", '^.*[^0-9]', ''), '')::bigint, s."created_at"
) AS n
FROM "staff" s JOIN "garage" gr ON gr."id" = s."garage_id";--> statement-breakpoint
UPDATE "staff" s SET "employee_code" = 'tmp-' || s."id" FROM "cvid_staff" c WHERE c."id" = s."id";--> statement-breakpoint
UPDATE "staff" s SET "employee_code" = c."code" || '_' || lpad(c.n::text, 4, '0') FROM "cvid_staff" c WHERE c."id" = s."id";--> statement-breakpoint

-- ---------- 3. Counters continue after the rewritten numbers ----------
INSERT INTO "document_sequence" ("garage_id", "kind", "period", "next_value")
SELECT "garage_id", "kind", '', max(n) + 1 FROM (
  SELECT i."garage_id", (CASE WHEN c."kind" = 'payment_memo' THEN 'payment_memo' ELSE 'invoice' END) AS "kind", c.n
    FROM "cvid_invoice" c JOIN "invoice" i ON i."id" = c."id"
  UNION ALL SELECT p."garage_id", 'receipt', c.n FROM "cvid_receipt" c JOIN "payment" p ON p."id" = c."id"
  UNION ALL SELECT o."garage_id", 'purchase_order', c.n FROM "cvid_po" c JOIN "purchase_order" o ON o."id" = c."id"
  UNION ALL SELECT x."garage_id", 'inspection', c.n FROM "cvid_inspection" c JOIN "inspection" x ON x."id" = c."id"
  UNION ALL SELECT x."garage_id", 'gate_pass', c.n FROM "cvid_gate_pass" c JOIN "gate_pass" x ON x."id" = c."id"
  UNION ALL SELECT c."garage_id", 'estimate', c.n FROM "cvid_estimate" c
  UNION ALL SELECT cu."garage_id", 'customer', c.n FROM "cvid_customer" c JOIN "customer" cu ON cu."id" = c."id"
  UNION ALL SELECT s."garage_id", 'employee', c.n FROM "cvid_staff" c JOIN "staff" s ON s."id" = c."id"
) x GROUP BY "garage_id", "kind"
ON CONFLICT ("garage_id", "kind", "period") DO UPDATE SET "next_value" = greatest("document_sequence"."next_value", excluded."next_value");--> statement-breakpoint

DROP TABLE "cvid_inspection";--> statement-breakpoint
DROP TABLE "cvid_gate_pass";--> statement-breakpoint
DROP TABLE "cvid_estimate";--> statement-breakpoint
DROP TABLE "cvid_invoice";--> statement-breakpoint
DROP TABLE "cvid_receipt";--> statement-breakpoint
DROP TABLE "cvid_po";--> statement-breakpoint
DROP TABLE "cvid_customer";--> statement-breakpoint
DROP TABLE "cvid_staff";
