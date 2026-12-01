CREATE TABLE "garage_part_brand" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garage_part_category" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"name" text NOT NULL,
	"hsn_code" text,
	"default_tax_rate" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "part" ADD COLUMN "garage_category_id" uuid;--> statement-breakpoint
ALTER TABLE "part" ADD COLUMN "garage_brand_id" uuid;--> statement-breakpoint
ALTER TABLE "garage_part_brand" ADD CONSTRAINT "garage_part_brand_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_part_category" ADD CONSTRAINT "garage_part_category_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "garage_part_brand_name_uq" ON "garage_part_brand" USING btree ("garage_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "garage_part_category_name_uq" ON "garage_part_category" USING btree ("garage_id",lower("name"));--> statement-breakpoint
ALTER TABLE "part" ADD CONSTRAINT "part_garage_category_id_garage_part_category_id_fk" FOREIGN KEY ("garage_category_id") REFERENCES "public"."garage_part_category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part" ADD CONSTRAINT "part_garage_brand_id_garage_part_brand_id_fk" FOREIGN KEY ("garage_brand_id") REFERENCES "public"."garage_part_brand"("id") ON DELETE set null ON UPDATE no action;