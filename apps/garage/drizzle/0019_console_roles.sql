CREATE TABLE "platform_role" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"areas" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_role_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "platform_admin" ADD COLUMN "platform_role_id" uuid;--> statement-breakpoint
ALTER TABLE "platform_admin" ADD CONSTRAINT "platform_admin_platform_role_id_platform_role_id_fk" FOREIGN KEY ("platform_role_id") REFERENCES "public"."platform_role"("id") ON DELETE set null ON UPDATE no action;