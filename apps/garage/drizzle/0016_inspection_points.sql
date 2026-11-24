CREATE TABLE "work_order_inspection_point" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"work_order_id" uuid NOT NULL,
	"title" text NOT NULL,
	"result" "inspection_result" NOT NULL,
	"note" text,
	"photo_url" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "work_order_inspection_point" ADD CONSTRAINT "work_order_inspection_point_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_inspection_point" ADD CONSTRAINT "work_order_inspection_point_work_order_id_work_order_id_fk" FOREIGN KEY ("work_order_id") REFERENCES "public"."work_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_inspection_point" ADD CONSTRAINT "work_order_inspection_point_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wo_inspection_point_wo_idx" ON "work_order_inspection_point" USING btree ("work_order_id","created_at");