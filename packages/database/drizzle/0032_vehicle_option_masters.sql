CREATE TABLE "fuel_master" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"status" "master_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fuel_master_code_unique" UNIQUE("code"),
	CONSTRAINT "fuel_master_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "transmission_master" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"status" "master_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transmission_master_code_unique" UNIQUE("code"),
	CONSTRAINT "transmission_master_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "vehicle_segment_master" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"status" "master_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicle_segment_master_code_unique" UNIQUE("code"),
	CONSTRAINT "vehicle_segment_master_name_unique" UNIQUE("name")
);
--> statement-breakpoint
INSERT INTO "fuel_master" ("id", "code", "name", "sort_order") VALUES
  (gen_random_uuid(), 'petrol', 'Petrol', 0),
  (gen_random_uuid(), 'diesel', 'Diesel', 1),
  (gen_random_uuid(), 'cng', 'CNG', 2),
  (gen_random_uuid(), 'lpg', 'LPG', 3),
  (gen_random_uuid(), 'electric', 'Electric', 4),
  (gen_random_uuid(), 'hybrid', 'Hybrid', 5)
ON CONFLICT ("code") DO NOTHING;--> statement-breakpoint
INSERT INTO "transmission_master" ("id", "code", "name", "sort_order") VALUES
  (gen_random_uuid(), 'manual', 'Manual', 0),
  (gen_random_uuid(), 'automatic', 'Automatic', 1),
  (gen_random_uuid(), 'amt', 'AMT', 2),
  (gen_random_uuid(), 'cvt', 'CVT', 3),
  (gen_random_uuid(), 'dct', 'DCT', 4),
  (gen_random_uuid(), 'imt', 'iMT', 5)
ON CONFLICT ("code") DO NOTHING;--> statement-breakpoint
INSERT INTO "vehicle_segment_master" ("id", "code", "name", "sort_order") VALUES
  (gen_random_uuid(), 'mass_market', 'Mass Market', 0),
  (gen_random_uuid(), 'premium', 'Premium', 1),
  (gen_random_uuid(), 'luxury', 'Luxury', 2),
  (gen_random_uuid(), 'performance', 'Performance', 3),
  (gen_random_uuid(), 'ev', 'EV', 4),
  (gen_random_uuid(), 'other', 'Other', 5)
ON CONFLICT ("code") DO NOTHING;--> statement-breakpoint
ALTER TABLE "vehicle_make" ALTER COLUMN "segment" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "vehicle_make" ALTER COLUMN "segment" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "vehicle_make" ALTER COLUMN "segment" SET DEFAULT 'mass_market';--> statement-breakpoint
ALTER TABLE "vehicle_variant" ALTER COLUMN "fuel" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "vehicle_variant" ALTER COLUMN "transmission" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "vehicle" ALTER COLUMN "fuel" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "vehicle" ALTER COLUMN "transmission" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "vehicle_make" ADD CONSTRAINT "vehicle_make_segment_vehicle_segment_master_code_fk" FOREIGN KEY ("segment") REFERENCES "public"."vehicle_segment_master"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "vehicle_variant" ADD CONSTRAINT "vehicle_variant_fuel_fuel_master_code_fk" FOREIGN KEY ("fuel") REFERENCES "public"."fuel_master"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "vehicle_variant" ADD CONSTRAINT "vehicle_variant_transmission_transmission_master_code_fk" FOREIGN KEY ("transmission") REFERENCES "public"."transmission_master"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_fuel_fuel_master_code_fk" FOREIGN KEY ("fuel") REFERENCES "public"."fuel_master"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_transmission_transmission_master_code_fk" FOREIGN KEY ("transmission") REFERENCES "public"."transmission_master"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
DROP TYPE "public"."fuel_type";--> statement-breakpoint
DROP TYPE "public"."transmission";--> statement-breakpoint
DROP TYPE "public"."vehicle_segment";