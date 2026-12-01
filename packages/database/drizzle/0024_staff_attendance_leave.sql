CREATE TYPE "public"."attendance_source" AS ENUM('manager', 'self', 'leave');--> statement-breakpoint
CREATE TYPE "public"."leave_status" AS ENUM('pending', 'approved', 'rejected', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."leave_type" AS ENUM('casual', 'sick', 'earned', 'unpaid');--> statement-breakpoint
CREATE TABLE "holiday" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"day" date NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leave_request" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"staff_id" uuid NOT NULL,
	"type" "leave_type" NOT NULL,
	"from_day" date NOT NULL,
	"to_day" date NOT NULL,
	"half_day" boolean DEFAULT false NOT NULL,
	"reason" text NOT NULL,
	"status" "leave_status" DEFAULT 'pending' NOT NULL,
	"applied_by" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD COLUMN "late_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD COLUMN "overtime_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD COLUMN "source" "attendance_source" DEFAULT 'manager' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD COLUMN "check_out_source" "attendance_source";--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD COLUMN "qr_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD COLUMN "check_in_distance_m" integer;--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD COLUMN "leave_type" "leave_type";--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD COLUMN "leave_request_id" uuid;--> statement-breakpoint
ALTER TABLE "holiday" ADD CONSTRAINT "holiday_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_request" ADD CONSTRAINT "leave_request_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_request" ADD CONSTRAINT "leave_request_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_request" ADD CONSTRAINT "leave_request_applied_by_user_id_fk" FOREIGN KEY ("applied_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_request" ADD CONSTRAINT "leave_request_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "holiday_garage_day_uq" ON "holiday" USING btree ("garage_id","day");--> statement-breakpoint
CREATE INDEX "leave_request_garage_status_idx" ON "leave_request" USING btree ("garage_id","status");--> statement-breakpoint
CREATE INDEX "leave_request_staff_idx" ON "leave_request" USING btree ("staff_id","from_day");--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD CONSTRAINT "staff_attendance_leave_request_id_leave_request_id_fk" FOREIGN KEY ("leave_request_id") REFERENCES "public"."leave_request"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_attendance_leave_request_idx" ON "staff_attendance" USING btree ("leave_request_id");--> statement-breakpoint
-- Attendance module: give existing garages' system roles the same rights new garages get from
-- src/config/role-templates.ts. Only adds the key where it is missing, so edited roles keep their choice.
UPDATE "role" SET "permissions" = "permissions" || '{"attendance":["view","create","edit","delete","export","settings"]}'::jsonb WHERE "key" = 'garage_admin' AND "is_system" AND NOT ("permissions" ? 'attendance');--> statement-breakpoint
UPDATE "role" SET "permissions" = "permissions" || '{"attendance":["view","create","edit","export"]}'::jsonb WHERE "key" = 'manager' AND "is_system" AND NOT ("permissions" ? 'attendance');--> statement-breakpoint
UPDATE "role" SET "permissions" = "permissions" || '{"attendance":["view","export"]}'::jsonb WHERE "key" = 'accountant' AND "is_system" AND NOT ("permissions" ? 'attendance');
