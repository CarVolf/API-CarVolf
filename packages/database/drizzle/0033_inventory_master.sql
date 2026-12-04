CREATE TABLE "inventory_master" (
	"id" uuid PRIMARY KEY NOT NULL,
	"part_number" text NOT NULL,
	"name" text NOT NULL,
	"type" "part_type" DEFAULT 'part' NOT NULL,
	"category_id" uuid,
	"brand_id" uuid,
	"description" text,
	"unit" text DEFAULT 'nos' NOT NULL,
	"hsn_code" text,
	"tax_rate" bigint DEFAULT 1800 NOT NULL,
	"mrp" bigint,
	"selling_price" bigint,
	"is_universal" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory_master_fit" (
	"item_id" uuid NOT NULL,
	"vehicle_model_id" uuid NOT NULL,
	CONSTRAINT "inventory_master_fit_item_id_vehicle_model_id_pk" PRIMARY KEY("item_id","vehicle_model_id")
);
--> statement-breakpoint
ALTER TABLE "part" ADD COLUMN "inventory_master_id" uuid;--> statement-breakpoint
ALTER TABLE "inventory_master" ADD CONSTRAINT "inventory_master_category_id_part_category_master_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."part_category_master"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_master" ADD CONSTRAINT "inventory_master_brand_id_part_brand_master_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."part_brand_master"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_master_fit" ADD CONSTRAINT "inventory_master_fit_item_id_inventory_master_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."inventory_master"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_master_fit" ADD CONSTRAINT "inventory_master_fit_vehicle_model_id_vehicle_model_id_fk" FOREIGN KEY ("vehicle_model_id") REFERENCES "public"."vehicle_model"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_master_number_uq" ON "inventory_master" USING btree (upper("part_number"));--> statement-breakpoint
CREATE INDEX "inventory_master_name_idx" ON "inventory_master" USING btree ("name");--> statement-breakpoint
CREATE INDEX "inventory_master_category_idx" ON "inventory_master" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "inventory_master_fit_model_idx" ON "inventory_master_fit" USING btree ("vehicle_model_id");--> statement-breakpoint
ALTER TABLE "part" ADD CONSTRAINT "part_inventory_master_id_inventory_master_id_fk" FOREIGN KEY ("inventory_master_id") REFERENCES "public"."inventory_master"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "part_garage_inventory_master_uq" ON "part" USING btree ("garage_id","inventory_master_id") WHERE "part"."deleted_at" is null and "part"."inventory_master_id" is not null;