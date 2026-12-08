ALTER TABLE "customer" ADD COLUMN "row_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "vehicle" ADD COLUMN "row_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "estimate" ADD COLUMN "decided_channel" text;--> statement-breakpoint
ALTER TABLE "estimate" ADD COLUMN "decided_by_user_id" text;--> statement-breakpoint
ALTER TABLE "estimate" ADD COLUMN "decided_by_customer_account_id" text;--> statement-breakpoint
ALTER TABLE "estimate" ADD COLUMN "decided_version" smallint;--> statement-breakpoint
ALTER TABLE "estimate" ADD COLUMN "decided_total" bigint;--> statement-breakpoint
ALTER TABLE "estimate" ADD COLUMN "row_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "inspection" ADD COLUMN "row_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "row_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "job_event" ADD COLUMN "visibility" text DEFAULT 'internal' NOT NULL;--> statement-breakpoint
ALTER TABLE "work_order" ADD COLUMN "row_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD COLUMN "row_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "row_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "estimate" ADD CONSTRAINT "estimate_decided_by_user_id_user_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;