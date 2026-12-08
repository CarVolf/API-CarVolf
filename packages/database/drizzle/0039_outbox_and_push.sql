CREATE TABLE "outbox_event" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid,
	"aggregate_type" text NOT NULL,
	"aggregate_id" uuid NOT NULL,
	"type" text NOT NULL,
	"schema_version" smallint DEFAULT 1 NOT NULL,
	"payload" jsonb NOT NULL,
	"actor_id" text,
	"request_id" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_error" text,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "push_delivery" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid,
	"notification_id" uuid,
	"outbox_event_id" uuid,
	"device_id" uuid NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"provider_message_id" text,
	"error" text,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "outbox_event" ADD CONSTRAINT "outbox_event_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_delivery" ADD CONSTRAINT "push_delivery_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_delivery" ADD CONSTRAINT "push_delivery_notification_id_notification_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notification"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_delivery" ADD CONSTRAINT "push_delivery_outbox_event_id_outbox_event_id_fk" FOREIGN KEY ("outbox_event_id") REFERENCES "public"."outbox_event"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_delivery" ADD CONSTRAINT "push_delivery_device_id_device_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."device"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outbox_event_pending_idx" ON "outbox_event" USING btree ("available_at","id") WHERE "outbox_event"."published_at" is null;--> statement-breakpoint
CREATE INDEX "outbox_event_garage_aggregate_idx" ON "outbox_event" USING btree ("garage_id","aggregate_type","aggregate_id","id");--> statement-breakpoint
CREATE INDEX "outbox_event_published_idx" ON "outbox_event" USING btree ("published_at") WHERE "outbox_event"."published_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "push_delivery_event_device_uq" ON "push_delivery" USING btree ("outbox_event_id","device_id") WHERE "push_delivery"."outbox_event_id" is not null;--> statement-breakpoint
CREATE INDEX "push_delivery_device_created_idx" ON "push_delivery" USING btree ("device_id","created_at");--> statement-breakpoint
CREATE INDEX "push_delivery_created_idx" ON "push_delivery" USING btree ("created_at");