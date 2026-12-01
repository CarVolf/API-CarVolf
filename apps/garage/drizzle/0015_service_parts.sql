CREATE TABLE "service_master_part" (
	"id" uuid PRIMARY KEY NOT NULL,
	"service_id" uuid NOT NULL,
	"part_category_id" uuid NOT NULL,
	"quantity" numeric(14, 3) DEFAULT '1' NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garage_service_part" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"garage_service_id" uuid NOT NULL,
	"part_id" uuid NOT NULL,
	"quantity" numeric(14, 3) DEFAULT '1' NOT NULL,
	"master_part_id" uuid,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "garage_service_part_qty_positive" CHECK ("garage_service_part"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "service_master_part" ADD CONSTRAINT "service_master_part_service_id_service_master_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."service_master"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_master_part" ADD CONSTRAINT "service_master_part_part_category_id_part_category_master_id_fk" FOREIGN KEY ("part_category_id") REFERENCES "public"."part_category_master"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_service_part" ADD CONSTRAINT "garage_service_part_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_service_part" ADD CONSTRAINT "garage_service_part_garage_service_id_garage_service_id_fk" FOREIGN KEY ("garage_service_id") REFERENCES "public"."garage_service"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_service_part" ADD CONSTRAINT "garage_service_part_part_id_part_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."part"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_service_part" ADD CONSTRAINT "garage_service_part_master_part_id_service_master_part_id_fk" FOREIGN KEY ("master_part_id") REFERENCES "public"."service_master_part"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_service_part" ADD CONSTRAINT "garage_service_part_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "service_master_part_uq" ON "service_master_part" USING btree ("service_id","part_category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "garage_service_part_uq" ON "garage_service_part" USING btree ("garage_service_id","part_id");--> statement-breakpoint
CREATE INDEX "garage_service_part_garage_idx" ON "garage_service_part" USING btree ("garage_id");