CREATE TABLE "api_idempotency" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid,
	"principal" text NOT NULL,
	"principal_id" text NOT NULL,
	"key" text NOT NULL,
	"method" text NOT NULL,
	"route" text NOT NULL,
	"request_hash" text NOT NULL,
	"state" text DEFAULT 'in_progress' NOT NULL,
	"locked_until" timestamp with time zone NOT NULL,
	"response_status" smallint,
	"response_body" jsonb,
	"resource_type" text,
	"resource_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "api_idempotency" ADD CONSTRAINT "api_idempotency_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "api_idempotency_principal_key_uq" ON "api_idempotency" USING btree ("principal","principal_id","key");--> statement-breakpoint
CREATE INDEX "api_idempotency_expires_idx" ON "api_idempotency" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "job_garage_idempotency_uq" ON "job" USING btree ("garage_id","idempotency_key") WHERE "job"."idempotency_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_order_garage_idempotency_uq" ON "purchase_order" USING btree ("garage_id","idempotency_key") WHERE "purchase_order"."idempotency_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_garage_idempotency_uq" ON "invoice" USING btree ("garage_id","idempotency_key") WHERE "invoice"."idempotency_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_garage_idempotency_uq" ON "payment" USING btree ("garage_id","idempotency_key") WHERE "payment"."idempotency_key" is not null;