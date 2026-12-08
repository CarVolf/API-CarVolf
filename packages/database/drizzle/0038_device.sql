CREATE TABLE "device" (
	"id" uuid PRIMARY KEY NOT NULL,
	"principal" text NOT NULL,
	"principal_id" text NOT NULL,
	"app" text NOT NULL,
	"install_id" text NOT NULL,
	"platform" text NOT NULL,
	"model" text,
	"os_version" text,
	"app_version" text,
	"push_provider" text,
	"push_token" text,
	"push_token_updated_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone,
	"last_ip_prefix" text,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "device_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "device_principal_install_uq" ON "device" USING btree ("principal","principal_id","install_id");--> statement-breakpoint
CREATE UNIQUE INDEX "device_push_token_uq" ON "device" USING btree ("push_token") WHERE "device"."push_token" is not null;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_device_id_device_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."device"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_device_idx" ON "session" USING btree ("device_id") WHERE "session"."device_id" is not null;