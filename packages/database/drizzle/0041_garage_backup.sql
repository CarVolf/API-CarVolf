CREATE TABLE "garage_backup" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"format" integer NOT NULL,
	"schema_tag" text NOT NULL,
	"row_counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"size_bytes" integer DEFAULT 0 NOT NULL,
	"data" "bytea",
	"drive_file_id" text,
	"drive_synced_at" timestamp with time zone,
	"error" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garage_backup_connection" (
	"garage_id" uuid PRIMARY KEY NOT NULL,
	"provider" text DEFAULT 'google_drive' NOT NULL,
	"account_email" text,
	"refresh_token_enc" text NOT NULL,
	"folder_id" text,
	"photos_folder_id" text,
	"last_error" text,
	"connected_by" text,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garage_backup_file" (
	"garage_id" uuid NOT NULL,
	"url_hash" text NOT NULL,
	"url" text NOT NULL,
	"drive_file_id" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "garage_backup_file_garage_id_url_hash_pk" PRIMARY KEY("garage_id","url_hash")
);
--> statement-breakpoint
ALTER TABLE "garage_backup" ADD CONSTRAINT "garage_backup_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_backup" ADD CONSTRAINT "garage_backup_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_backup_connection" ADD CONSTRAINT "garage_backup_connection_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_backup_connection" ADD CONSTRAINT "garage_backup_connection_connected_by_user_id_fk" FOREIGN KEY ("connected_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_backup_file" ADD CONSTRAINT "garage_backup_file_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "garage_backup_garage_created_idx" ON "garage_backup" USING btree ("garage_id","created_at");