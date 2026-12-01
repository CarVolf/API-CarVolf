ALTER TABLE "service_master" ADD COLUMN "sort_order" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Keep today's order (alphabetical within each category) as the starting drag order.
UPDATE "service_master" AS s SET "sort_order" = r.rn
FROM (SELECT "id", (row_number() OVER (PARTITION BY "category_id" ORDER BY "name") - 1)::smallint AS rn FROM "service_master") AS r
WHERE s."id" = r."id";
