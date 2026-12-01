CREATE TABLE "facility_master" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "facility_master_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE INDEX "facility_master_sort_idx" ON "facility_master" USING btree ("sort_order","name");--> statement-breakpoint
INSERT INTO "facility_master" ("id", "name", "sort_order") VALUES
  (gen_random_uuid(), 'Service Bays', 0),
  (gen_random_uuid(), 'Waiting Lounge', 1),
  (gen_random_uuid(), 'Customer Parking', 2),
  (gen_random_uuid(), 'AC Workshop', 3),
  (gen_random_uuid(), 'Wheel Alignment', 4),
  (gen_random_uuid(), 'Diagnostic Tools', 5),
  (gen_random_uuid(), 'Car Wash', 6),
  (gen_random_uuid(), 'Pick & Drop', 7)
ON CONFLICT ("name") DO NOTHING;
