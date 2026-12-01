CREATE TYPE "public"."attendance_status" AS ENUM('present', 'absent', 'half_day', 'leave', 'holiday');--> statement-breakpoint
CREATE TYPE "public"."bay_type" AS ENUM('flat', 'hydraulic_lift', 'detailing', 'ev');--> statement-breakpoint
CREATE TYPE "public"."billing_cycle" AS ENUM('monthly', 'yearly');--> statement-breakpoint
CREATE TYPE "public"."change_request_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."contact_channel" AS ENUM('whatsapp', 'phone', 'email', 'sms');--> statement-breakpoint
CREATE TYPE "public"."customer_type" AS ENUM('individual', 'business', 'fleet');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('ready', 'gate_pass_issued', 'delivered');--> statement-breakpoint
CREATE TYPE "public"."employment_type" AS ENUM('full_time', 'part_time', 'contract', 'intern');--> statement-breakpoint
CREATE TYPE "public"."estimate_status" AS ENUM('draft', 'sent', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."follow_up_status" AS ENUM('not_contacted', 'will_return', 'not_interested', 'returned');--> statement-breakpoint
CREATE TYPE "public"."fuel_level" AS ENUM('empty', 'quarter', 'half', 'three_quarter', 'full');--> statement-breakpoint
CREATE TYPE "public"."fuel_type" AS ENUM('petrol', 'diesel', 'cng', 'lpg', 'electric', 'hybrid');--> statement-breakpoint
CREATE TYPE "public"."garage_status" AS ENUM('pending', 'trial', 'active', 'inactive', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."garage_type" AS ENUM('independent', 'franchise', 'authorised_service_centre', 'multi_brand', 'detailing_studio');--> statement-breakpoint
CREATE TYPE "public"."gate_verify_method" AS ENUM('scan', 'otp');--> statement-breakpoint
CREATE TYPE "public"."id_proof_type" AS ENUM('driving_licence', 'aadhaar', 'pan', 'voter_id', 'passport', 'company_id', 'other');--> statement-breakpoint
CREATE TYPE "public"."inspection_result" AS ENUM('ok', 'attention', 'issue');--> statement-breakpoint
CREATE TYPE "public"."inspection_status" AS ENUM('draft', 'completed');--> statement-breakpoint
CREATE TYPE "public"."inspection_type" AS ENUM('pre_service', 'insurance_survey', 'pre_delivery', 'diagnostics', 'full');--> statement-breakpoint
CREATE TYPE "public"."invoice_kind" AS ENUM('tax_invoice', 'payment_memo');--> statement-breakpoint
CREATE TYPE "public"."invoice_status" AS ENUM('draft', 'issued', 'void');--> statement-breakpoint
CREATE TYPE "public"."job_source" AS ENUM('walk_in', 'appointment', 'pick_up', 'tow_in');--> statement-breakpoint
CREATE TYPE "public"."job_stage" AS ENUM('checked_in', 'inspection', 'estimate', 'in_service', 'quality_check', 'ready_for_delivery', 'delivered', 'rwr', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."line_kind" AS ENUM('service', 'part', 'labour', 'other');--> statement-breakpoint
CREATE TYPE "public"."master_status" AS ENUM('active', 'inactive', 'upcoming');--> statement-breakpoint
CREATE TYPE "public"."part_availability" AS ENUM('available', 'reserved', 'issued', 'pending');--> statement-breakpoint
CREATE TYPE "public"."part_type" AS ENUM('part', 'consumable', 'tool', 'other');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('upi', 'cash', 'card', 'bank_transfer', 'cheque', 'net_banking', 'wallet');--> statement-breakpoint
CREATE TYPE "public"."payment_record_status" AS ENUM('received', 'refunded', 'bounced');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('unpaid', 'partial', 'paid');--> statement-breakpoint
CREATE TYPE "public"."platform_admin_role" AS ENUM('super_admin', 'admin');--> statement-breakpoint
CREATE TYPE "public"."priority" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."purchase_order_status" AS ENUM('draft', 'pending', 'partially_received', 'received', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."qc_result" AS ENUM('pass', 'fail');--> statement-breakpoint
CREATE TYPE "public"."receiver_relation" AS ENUM('owner', 'family', 'driver', 'company_representative', 'other');--> statement-breakpoint
CREATE TYPE "public"."record_status" AS ENUM('active', 'invited', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."rwr_reason" AS ENUM('cost_too_high', 'repair_elsewhere', 'diagnosis_only', 'parts_unavailable', 'time_too_long', 'other');--> statement-breakpoint
CREATE TYPE "public"."rwr_stage" AS ENUM('check_in', 'inspection', 'estimate', 'service_order', 'delivery');--> statement-breakpoint
CREATE TYPE "public"."stock_reason" AS ENUM('opening', 'purchase_receipt', 'customer_return', 'correction', 'damaged', 'used_in_service', 'returned_from_service', 'transfer_in', 'transfer_out');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('trialing', 'active', 'past_due', 'cancelled', 'expired');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('pending', 'in_progress', 'done', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."transmission" AS ENUM('manual', 'automatic', 'amt', 'cvt', 'dct', 'imt');--> statement-breakpoint
CREATE TYPE "public"."vehicle_segment" AS ENUM('mass_market', 'premium', 'luxury', 'performance', 'ev', 'other');--> statement-breakpoint
CREATE TYPE "public"."vehicle_status" AS ENUM('active', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."work_order_source" AS ENUM('inspection', 'estimate', 'manual');--> statement-breakpoint
CREATE TYPE "public"."work_order_status" AS ENUM('received', 'in_progress', 'awaiting_parts', 'paused', 'awaiting_qc', 'completed', 'delivered', 'rwr', 'cancelled');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"phone" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "addon" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"unit" text NOT NULL,
	"price" bigint NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "addon_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "city" (
	"id" uuid PRIMARY KEY NOT NULL,
	"state_id" uuid NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "part_brand_master" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"is_oem" boolean DEFAULT false NOT NULL,
	CONSTRAINT "part_brand_master_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "part_category_master" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"hsn_code" text,
	"default_tax_rate" bigint,
	CONSTRAINT "part_category_master_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "plan" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"price_monthly" bigint,
	"price_yearly" bigint,
	"max_branches" integer,
	"max_staff" integer,
	"max_vehicles_per_month" integer,
	"trial_days" smallint DEFAULT 14 NOT NULL,
	"is_popular" boolean DEFAULT false NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "plan_module" (
	"plan_id" uuid NOT NULL,
	"module_key" text NOT NULL,
	CONSTRAINT "plan_module_plan_id_module_key_pk" PRIMARY KEY("plan_id","module_key")
);
--> statement-breakpoint
CREATE TABLE "plan_service" (
	"plan_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	CONSTRAINT "plan_service_plan_id_service_id_pk" PRIMARY KEY("plan_id","service_id")
);
--> statement-breakpoint
CREATE TABLE "platform_admin" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"role" "platform_admin_role" DEFAULT 'admin' NOT NULL,
	"areas" text[] DEFAULT '{}' NOT NULL,
	"status" "record_status" DEFAULT 'invited' NOT NULL,
	"invited_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_admin_userId_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "platform_setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "service_category" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "service_category_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "service_master" (
	"id" uuid PRIMARY KEY NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"sac_code" text,
	"default_price" bigint NOT NULL,
	"default_minutes" integer NOT NULL,
	"tax_rate" bigint DEFAULT 1800 NOT NULL,
	"status" "master_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "state" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"gst_code" text NOT NULL,
	"is_union_territory" boolean DEFAULT false NOT NULL,
	CONSTRAINT "state_name_unique" UNIQUE("name"),
	CONSTRAINT "state_code_unique" UNIQUE("code"),
	CONSTRAINT "state_gstCode_unique" UNIQUE("gst_code")
);
--> statement-breakpoint
CREATE TABLE "vehicle_make" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"segment" "vehicle_segment" DEFAULT 'mass_market' NOT NULL,
	"country" text,
	"logo_key" text,
	"status" "master_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicle_make_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "vehicle_model" (
	"id" uuid PRIMARY KEY NOT NULL,
	"make_id" uuid NOT NULL,
	"name" text NOT NULL,
	"body_type" text,
	"launch_year" smallint,
	"status" "master_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vehicle_variant" (
	"id" uuid PRIMARY KEY NOT NULL,
	"model_id" uuid NOT NULL,
	"name" text NOT NULL,
	"fuel" "fuel_type" NOT NULL,
	"transmission" "transmission" NOT NULL,
	"engine_cc" integer,
	"battery_kwh" integer,
	"status" "master_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bay" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "bay_type" DEFAULT 'flat' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "branch" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"type" text,
	"is_primary" boolean DEFAULT false NOT NULL,
	"gstin" text,
	"address_line1" text,
	"address_line2" text,
	"city_id" uuid,
	"state_id" uuid,
	"pincode" text,
	"phone" text,
	"email" text,
	"upi_id" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"manager_staff_id" uuid,
	"status" "record_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "garage" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"legal_name" text,
	"type" "garage_type" DEFAULT 'independent' NOT NULL,
	"status" "garage_status" DEFAULT 'pending' NOT NULL,
	"gstin" text,
	"pan" text,
	"phone" text,
	"email" text,
	"website" text,
	"tagline" text,
	"description" text,
	"established_year" smallint,
	"logo_key" text,
	"cover_key" text,
	"profile" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"requires_approval" boolean DEFAULT true NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "garage_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "garage_addon" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"addon_id" uuid NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garage_change_request" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"field" text NOT NULL,
	"current_value" jsonb,
	"requested_value" jsonb NOT NULL,
	"status" "change_request_status" DEFAULT 'pending' NOT NULL,
	"requested_by" text,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garage_module_override" (
	"garage_id" uuid NOT NULL,
	"module_key" text NOT NULL,
	"enabled" boolean NOT NULL,
	"reason" text,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "garage_module_override_garage_id_module_key_pk" PRIMARY KEY("garage_id","module_key")
);
--> statement-breakpoint
CREATE TABLE "garage_service" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"branch_id" uuid,
	"service_master_id" uuid,
	"name" text NOT NULL,
	"category" text,
	"sac_code" text,
	"price" bigint NOT NULL,
	"price_includes_tax" boolean DEFAULT false NOT NULL,
	"price_may_vary" boolean DEFAULT false NOT NULL,
	"minutes" integer NOT NULL,
	"tax_rate" bigint DEFAULT 1800 NOT NULL,
	"warranty_days" integer,
	"is_member_only" boolean DEFAULT false NOT NULL,
	"is_visible_to_customers" boolean DEFAULT true NOT NULL,
	"is_featured" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garage_setting" (
	"garage_id" uuid NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "garage_setting_garage_id_key_pk" PRIMARY KEY("garage_id","key")
);
--> statement-breakpoint
CREATE TABLE "garage_subscription" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"cycle" "billing_cycle" DEFAULT 'monthly' NOT NULL,
	"status" "subscription_status" DEFAULT 'trialing' NOT NULL,
	"seats" integer,
	"price" bigint,
	"trial_ends_at" timestamp with time zone,
	"current_period_start" timestamp with time zone NOT NULL,
	"current_period_end" timestamp with time zone NOT NULL,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_system" boolean DEFAULT false NOT NULL,
	"permissions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"user_id" text,
	"role_id" uuid,
	"employee_code" text NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"email" text,
	"department" text,
	"designation" text,
	"employment_type" "employment_type" DEFAULT 'full_time' NOT NULL,
	"shift" text,
	"joining_date" date,
	"reporting_to_id" uuid,
	"salary" bigint,
	"skills" text[] DEFAULT '{}' NOT NULL,
	"is_driver" boolean DEFAULT false NOT NULL,
	"emergency_contact" jsonb,
	"avatar_key" text,
	"status" "record_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "staff_attendance" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"staff_id" uuid NOT NULL,
	"day" date NOT NULL,
	"status" "attendance_status" NOT NULL,
	"check_in" timestamp with time zone,
	"check_out" timestamp with time zone,
	"note" text,
	"marked_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_branch" (
	"staff_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"is_home" boolean DEFAULT false NOT NULL,
	CONSTRAINT "staff_branch_staff_id_branch_id_pk" PRIMARY KEY("staff_id","branch_id")
);
--> statement-breakpoint
CREATE TABLE "tax_rate" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"category" text NOT NULL,
	"hsn_sac" text,
	"rate" bigint NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"code" text NOT NULL,
	"type" "customer_type" DEFAULT 'individual' NOT NULL,
	"name" text NOT NULL,
	"company_name" text,
	"phone" text NOT NULL,
	"whatsapp" text,
	"email" text,
	"date_of_birth" date,
	"gender" text,
	"gstin" text,
	"address_line1" text,
	"address_line2" text,
	"city_id" uuid,
	"state_id" uuid,
	"pincode" text,
	"preferred_channel" "contact_channel" DEFAULT 'whatsapp' NOT NULL,
	"referred_by_id" uuid,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"notes" text,
	"marketing_opt_in" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "vehicle" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"variant_id" uuid,
	"make" text NOT NULL,
	"model" text NOT NULL,
	"variant" text,
	"registration_no" text NOT NULL,
	"registration_key" text NOT NULL,
	"vin" text,
	"engine_no" text,
	"year" smallint,
	"fuel" "fuel_type",
	"transmission" "transmission",
	"colour" text,
	"odometer_km" integer,
	"insurance_provider" text,
	"insurance_policy_no" text,
	"insurance_expiry" date,
	"puc_expiry" date,
	"rc_expiry" date,
	"warranty_expiry" date,
	"next_service_due" date,
	"next_service_km" integer,
	"qr_token" text NOT NULL,
	"status" "vehicle_status" DEFAULT 'active' NOT NULL,
	"notes" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "vehicle_ownership" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"from_at" timestamp with time zone DEFAULT now() NOT NULL,
	"to_at" timestamp with time zone,
	"changed_by" text
);
--> statement-breakpoint
CREATE TABLE "delivery" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"status" "delivery_status" DEFAULT 'ready' NOT NULL,
	"checklist" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"delivered_at" timestamp with time zone,
	"delivered_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_jobId_unique" UNIQUE("job_id")
);
--> statement-breakpoint
CREATE TABLE "estimate" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"number" text NOT NULL,
	"version" smallint DEFAULT 1 NOT NULL,
	"is_current" boolean DEFAULT true NOT NULL,
	"status" "estimate_status" DEFAULT 'draft' NOT NULL,
	"with_gst" boolean DEFAULT true NOT NULL,
	"valid_until" timestamp with time zone,
	"subtotal" bigint DEFAULT 0 NOT NULL,
	"discount" bigint DEFAULT 0 NOT NULL,
	"tax_total" bigint DEFAULT 0 NOT NULL,
	"total" bigint DEFAULT 0 NOT NULL,
	"notes" text,
	"sent_at" timestamp with time zone,
	"decided_at" timestamp with time zone,
	"rejection_reason" "rwr_reason",
	"prepared_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "estimate_line" (
	"id" uuid PRIMARY KEY NOT NULL,
	"estimate_id" uuid NOT NULL,
	"minutes" integer,
	"kind" "line_kind" NOT NULL,
	"garage_service_id" uuid,
	"part_id" uuid,
	"description" text NOT NULL,
	"hsn_sac" text,
	"quantity" numeric(14, 3) DEFAULT '1' NOT NULL,
	"unit" text DEFAULT 'nos' NOT NULL,
	"unit_price" bigint NOT NULL,
	"discount" bigint DEFAULT 0 NOT NULL,
	"tax_rate" bigint DEFAULT 0 NOT NULL,
	"taxable_amount" bigint NOT NULL,
	"tax_amount" bigint DEFAULT 0 NOT NULL,
	"total" bigint NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gate_pass" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"delivery_id" uuid NOT NULL,
	"number" text NOT NULL,
	"receiver_name" text NOT NULL,
	"receiver_phone" text NOT NULL,
	"relation" "receiver_relation" DEFAULT 'owner' NOT NULL,
	"id_proof_type" "id_proof_type" NOT NULL,
	"id_proof_last4" text,
	"odometer_out" integer,
	"fuel_out" "fuel_level",
	"remarks" text,
	"scan_token" text NOT NULL,
	"otp_hash" text NOT NULL,
	"otp_expires_at" timestamp with time zone NOT NULL,
	"otp_attempts" smallint DEFAULT 0 NOT NULL,
	"verified_at" timestamp with time zone,
	"verified_method" "gate_verify_method",
	"verified_by" text,
	"revoked_at" timestamp with time zone,
	"issued_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inspection" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"number" text NOT NULL,
	"type" "inspection_type" DEFAULT 'pre_service' NOT NULL,
	"status" "inspection_status" DEFAULT 'draft' NOT NULL,
	"priority" "priority" DEFAULT 'medium' NOT NULL,
	"inspector_staff_id" uuid,
	"notes" text,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inspection_item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"inspection_id" uuid NOT NULL,
	"section" text NOT NULL,
	"component" text NOT NULL,
	"result" "inspection_result",
	"condition" text,
	"action" text,
	"part_id" uuid,
	"remarks" text,
	"sort_order" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"job_number" text NOT NULL,
	"customer_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"source" "job_source" DEFAULT 'walk_in' NOT NULL,
	"stage" "job_stage" DEFAULT 'checked_in' NOT NULL,
	"complaint" text,
	"odometer_in" integer,
	"fuel_in" "fuel_level",
	"advisor_staff_id" uuid,
	"reopened_from_job_id" uuid,
	"checked_in_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_event" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"type" text NOT NULL,
	"message" text,
	"data" jsonb,
	"actor_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "qc_check" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"work_order_id" uuid NOT NULL,
	"attempt" smallint DEFAULT 1 NOT NULL,
	"result" "qc_result",
	"score" smallint,
	"inspector_staff_id" uuid,
	"notes" text,
	"checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "qc_check_item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"qc_check_id" uuid NOT NULL,
	"section" text NOT NULL,
	"item" text NOT NULL,
	"passed" boolean,
	"remarks" text,
	"sort_order" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rwr_case" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"stage" "rwr_stage" NOT NULL,
	"reason" "rwr_reason" NOT NULL,
	"reason_note" text,
	"follow_up_status" "follow_up_status" DEFAULT 'not_contacted' NOT NULL,
	"follow_up_notes" text,
	"follow_up_at" timestamp with time zone,
	"handed_back_at" timestamp with time zone,
	"returned_job_id" uuid,
	"raised_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rwr_case_jobId_unique" UNIQUE("job_id")
);
--> statement-breakpoint
CREATE TABLE "work_order" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"number" text NOT NULL,
	"source" "work_order_source" DEFAULT 'manual' NOT NULL,
	"source_inspection_id" uuid,
	"source_estimate_id" uuid,
	"status" "work_order_status" DEFAULT 'received' NOT NULL,
	"bay_id" uuid,
	"engineer_staff_id" uuid,
	"instructions" text,
	"started_at" timestamp with time zone,
	"expected_delivery_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"is_locked" boolean DEFAULT false NOT NULL,
	"reopen_count" smallint DEFAULT 0 NOT NULL,
	"estimated_total" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_order_line" (
	"id" uuid PRIMARY KEY NOT NULL,
	"work_order_id" uuid NOT NULL,
	"availability" "part_availability",
	"kind" "line_kind" NOT NULL,
	"garage_service_id" uuid,
	"part_id" uuid,
	"description" text NOT NULL,
	"hsn_sac" text,
	"quantity" numeric(14, 3) DEFAULT '1' NOT NULL,
	"unit" text DEFAULT 'nos' NOT NULL,
	"unit_price" bigint NOT NULL,
	"discount" bigint DEFAULT 0 NOT NULL,
	"tax_rate" bigint DEFAULT 0 NOT NULL,
	"taxable_amount" bigint NOT NULL,
	"tax_amount" bigint DEFAULT 0 NOT NULL,
	"total" bigint NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_order_recommendation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"work_order_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"text" text NOT NULL,
	"priority" "priority" DEFAULT 'medium' NOT NULL,
	"due_km" integer,
	"due_date" timestamp with time zone,
	"resolved_job_id" uuid,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_order_task" (
	"id" uuid PRIMARY KEY NOT NULL,
	"work_order_id" uuid NOT NULL,
	"title" text NOT NULL,
	"action" text,
	"status" "task_status" DEFAULT 'pending' NOT NULL,
	"assignee_staff_id" uuid,
	"source_inspection_item_id" uuid,
	"estimated_minutes" integer,
	"completed_at" timestamp with time zone,
	"sort_order" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "part" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"part_number" text NOT NULL,
	"name" text NOT NULL,
	"type" "part_type" DEFAULT 'part' NOT NULL,
	"category_id" uuid,
	"category" text,
	"brand_id" uuid,
	"brand" text,
	"description" text,
	"unit" text DEFAULT 'nos' NOT NULL,
	"hsn_code" text,
	"tax_rate" bigint DEFAULT 1800 NOT NULL,
	"purchase_price" bigint,
	"selling_price" bigint NOT NULL,
	"mrp" bigint,
	"reorder_level" numeric(14, 3),
	"max_level" numeric(14, 3),
	"is_universal" boolean DEFAULT false NOT NULL,
	"image_keys" text[] DEFAULT '{}' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "part_compatibility" (
	"part_id" uuid NOT NULL,
	"vehicle_model_id" uuid NOT NULL,
	CONSTRAINT "part_compatibility_part_id_vehicle_model_id_pk" PRIMARY KEY("part_id","vehicle_model_id")
);
--> statement-breakpoint
CREATE TABLE "purchase_order" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"number" text NOT NULL,
	"status" "purchase_order_status" DEFAULT 'draft' NOT NULL,
	"work_order_id" uuid,
	"expected_date" date,
	"payment_terms_days" smallint,
	"subtotal" bigint DEFAULT 0 NOT NULL,
	"tax_total" bigint DEFAULT 0 NOT NULL,
	"total" bigint DEFAULT 0 NOT NULL,
	"notes" text,
	"created_by" text,
	"approved_by" text,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_order_line" (
	"id" uuid PRIMARY KEY NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"part_id" uuid NOT NULL,
	"quantity_ordered" numeric(14, 3) NOT NULL,
	"quantity_received" numeric(14, 3) DEFAULT '0' NOT NULL,
	"unit_cost" bigint,
	"tax_rate" bigint DEFAULT 1800 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "po_line_received_le_ordered" CHECK ("purchase_order_line"."quantity_received" <= "purchase_order_line"."quantity_ordered")
);
--> statement-breakpoint
CREATE TABLE "stock_level" (
	"garage_id" uuid NOT NULL,
	"part_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"on_hand" numeric(14, 3) DEFAULT '0' NOT NULL,
	"reserved" numeric(14, 3) DEFAULT '0' NOT NULL,
	"rack" text,
	"shelf" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_level_part_id_branch_id_pk" PRIMARY KEY("part_id","branch_id"),
	CONSTRAINT "stock_level_reserved_nonneg" CHECK ("stock_level"."reserved" >= 0)
);
--> statement-breakpoint
CREATE TABLE "stock_movement" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"part_id" uuid NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"reason" "stock_reason" NOT NULL,
	"unit_cost" bigint,
	"ref_type" text,
	"ref_id" uuid,
	"note" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movement_nonzero" CHECK ("stock_movement"."quantity" <> 0)
);
--> statement-breakpoint
CREATE TABLE "supplier" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text,
	"gstin" text,
	"pan" text,
	"contact_person" text,
	"phone" text,
	"email" text,
	"address" text,
	"payment_terms_days" smallint,
	"credit_limit" bigint,
	"bank_details" jsonb,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "invoice" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"job_id" uuid,
	"customer_id" uuid NOT NULL,
	"vehicle_id" uuid,
	"number" text,
	"kind" "invoice_kind" DEFAULT 'tax_invoice' NOT NULL,
	"status" "invoice_status" DEFAULT 'draft' NOT NULL,
	"payment_status" "payment_status" DEFAULT 'unpaid' NOT NULL,
	"financial_year" text,
	"seller_gstin" text,
	"customer_name" text NOT NULL,
	"customer_gstin" text,
	"billing_address" jsonb,
	"place_of_supply_state_id" uuid,
	"is_inter_state" boolean DEFAULT false NOT NULL,
	"reverse_charge" boolean DEFAULT false NOT NULL,
	"subtotal" bigint DEFAULT 0 NOT NULL,
	"discount" bigint DEFAULT 0 NOT NULL,
	"taxable_amount" bigint DEFAULT 0 NOT NULL,
	"cgst" bigint DEFAULT 0 NOT NULL,
	"sgst" bigint DEFAULT 0 NOT NULL,
	"igst" bigint DEFAULT 0 NOT NULL,
	"round_off" bigint DEFAULT 0 NOT NULL,
	"total" bigint DEFAULT 0 NOT NULL,
	"amount_paid" bigint DEFAULT 0 NOT NULL,
	"pay_later" boolean DEFAULT false NOT NULL,
	"due_date" date,
	"notes" text,
	"terms" text,
	"issued_at" timestamp with time zone,
	"issued_by" text,
	"voided_at" timestamp with time zone,
	"void_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_paid_le_total" CHECK ("invoice"."amount_paid" <= "invoice"."total")
);
--> statement-breakpoint
CREATE TABLE "invoice_line" (
	"id" uuid PRIMARY KEY NOT NULL,
	"invoice_id" uuid NOT NULL,
	"kind" "line_kind" NOT NULL,
	"garage_service_id" uuid,
	"part_id" uuid,
	"description" text NOT NULL,
	"hsn_sac" text,
	"quantity" numeric(14, 3) DEFAULT '1' NOT NULL,
	"unit" text DEFAULT 'nos' NOT NULL,
	"unit_price" bigint NOT NULL,
	"discount" bigint DEFAULT 0 NOT NULL,
	"taxable_amount" bigint NOT NULL,
	"tax_rate" bigint DEFAULT 0 NOT NULL,
	"cgst" bigint DEFAULT 0 NOT NULL,
	"sgst" bigint DEFAULT 0 NOT NULL,
	"igst" bigint DEFAULT 0 NOT NULL,
	"total" bigint NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"receipt_number" text NOT NULL,
	"method" "payment_method" NOT NULL,
	"amount" bigint NOT NULL,
	"reference" text,
	"status" "payment_record_status" DEFAULT 'received' NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"received_by" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_amount_positive" CHECK ("payment"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "payment_allocation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"payment_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_allocation_positive" CHECK ("payment_allocation"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "activity_log" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid,
	"actor_id" text,
	"actor_label" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"summary" text,
	"before" jsonb,
	"after" jsonb,
	"ip" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attachment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid,
	"owner_type" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"purpose" text,
	"storage_key" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"uploaded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attachment_storageKey_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "document_sequence" (
	"garage_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"period" text DEFAULT '' NOT NULL,
	"next_value" bigint DEFAULT 1 NOT NULL,
	CONSTRAINT "document_sequence_garage_id_kind_period_pk" PRIMARY KEY("garage_id","kind","period")
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"severity" text DEFAULT 'info' NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"entity_type" text,
	"entity_id" uuid,
	"read_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city" ADD CONSTRAINT "city_state_id_state_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."state"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_module" ADD CONSTRAINT "plan_module_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_service" ADD CONSTRAINT "plan_service_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_service" ADD CONSTRAINT "plan_service_service_id_service_master_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."service_master"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_admin" ADD CONSTRAINT "platform_admin_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_admin" ADD CONSTRAINT "platform_admin_invited_by_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_setting" ADD CONSTRAINT "platform_setting_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_master" ADD CONSTRAINT "service_master_category_id_service_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."service_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_model" ADD CONSTRAINT "vehicle_model_make_id_vehicle_make_id_fk" FOREIGN KEY ("make_id") REFERENCES "public"."vehicle_make"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_variant" ADD CONSTRAINT "vehicle_variant_model_id_vehicle_model_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."vehicle_model"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bay" ADD CONSTRAINT "bay_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bay" ADD CONSTRAINT "bay_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch" ADD CONSTRAINT "branch_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch" ADD CONSTRAINT "branch_city_id_city_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."city"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch" ADD CONSTRAINT "branch_state_id_state_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."state"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage" ADD CONSTRAINT "garage_approved_by_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_addon" ADD CONSTRAINT "garage_addon_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_addon" ADD CONSTRAINT "garage_addon_addon_id_addon_id_fk" FOREIGN KEY ("addon_id") REFERENCES "public"."addon"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_change_request" ADD CONSTRAINT "garage_change_request_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_change_request" ADD CONSTRAINT "garage_change_request_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_change_request" ADD CONSTRAINT "garage_change_request_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_module_override" ADD CONSTRAINT "garage_module_override_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_module_override" ADD CONSTRAINT "garage_module_override_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_service" ADD CONSTRAINT "garage_service_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_service" ADD CONSTRAINT "garage_service_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_service" ADD CONSTRAINT "garage_service_service_master_id_service_master_id_fk" FOREIGN KEY ("service_master_id") REFERENCES "public"."service_master"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_setting" ADD CONSTRAINT "garage_setting_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_setting" ADD CONSTRAINT "garage_setting_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_subscription" ADD CONSTRAINT "garage_subscription_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garage_subscription" ADD CONSTRAINT "garage_subscription_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role" ADD CONSTRAINT "role_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_role_id_role_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."role"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD CONSTRAINT "staff_attendance_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD CONSTRAINT "staff_attendance_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_attendance" ADD CONSTRAINT "staff_attendance_marked_by_user_id_fk" FOREIGN KEY ("marked_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_branch" ADD CONSTRAINT "staff_branch_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_branch" ADD CONSTRAINT "staff_branch_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rate" ADD CONSTRAINT "tax_rate_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_city_id_city_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."city"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_state_id_state_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."state"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_customer_id_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_variant_id_vehicle_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."vehicle_variant"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_ownership" ADD CONSTRAINT "vehicle_ownership_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_ownership" ADD CONSTRAINT "vehicle_ownership_vehicle_id_vehicle_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_ownership" ADD CONSTRAINT "vehicle_ownership_customer_id_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_ownership" ADD CONSTRAINT "vehicle_ownership_changed_by_user_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_delivered_by_user_id_fk" FOREIGN KEY ("delivered_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate" ADD CONSTRAINT "estimate_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate" ADD CONSTRAINT "estimate_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate" ADD CONSTRAINT "estimate_prepared_by_staff_id_fk" FOREIGN KEY ("prepared_by") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate_line" ADD CONSTRAINT "estimate_line_estimate_id_estimate_id_fk" FOREIGN KEY ("estimate_id") REFERENCES "public"."estimate"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate_line" ADD CONSTRAINT "estimate_line_garage_service_id_garage_service_id_fk" FOREIGN KEY ("garage_service_id") REFERENCES "public"."garage_service"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate_line" ADD CONSTRAINT "estimate_line_part_id_part_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."part"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_pass" ADD CONSTRAINT "gate_pass_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_pass" ADD CONSTRAINT "gate_pass_delivery_id_delivery_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "public"."delivery"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_pass" ADD CONSTRAINT "gate_pass_verified_by_user_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_pass" ADD CONSTRAINT "gate_pass_issued_by_user_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection" ADD CONSTRAINT "inspection_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection" ADD CONSTRAINT "inspection_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection" ADD CONSTRAINT "inspection_inspector_staff_id_staff_id_fk" FOREIGN KEY ("inspector_staff_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_item" ADD CONSTRAINT "inspection_item_inspection_id_inspection_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_item" ADD CONSTRAINT "inspection_item_part_id_part_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."part"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_customer_id_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_vehicle_id_vehicle_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicle"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_advisor_staff_id_staff_id_fk" FOREIGN KEY ("advisor_staff_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_event" ADD CONSTRAINT "job_event_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_event" ADD CONSTRAINT "job_event_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_event" ADD CONSTRAINT "job_event_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_check" ADD CONSTRAINT "qc_check_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_check" ADD CONSTRAINT "qc_check_work_order_id_work_order_id_fk" FOREIGN KEY ("work_order_id") REFERENCES "public"."work_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_check" ADD CONSTRAINT "qc_check_inspector_staff_id_staff_id_fk" FOREIGN KEY ("inspector_staff_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_check_item" ADD CONSTRAINT "qc_check_item_qc_check_id_qc_check_id_fk" FOREIGN KEY ("qc_check_id") REFERENCES "public"."qc_check"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rwr_case" ADD CONSTRAINT "rwr_case_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rwr_case" ADD CONSTRAINT "rwr_case_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rwr_case" ADD CONSTRAINT "rwr_case_raised_by_user_id_fk" FOREIGN KEY ("raised_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_source_inspection_id_inspection_id_fk" FOREIGN KEY ("source_inspection_id") REFERENCES "public"."inspection"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_source_estimate_id_estimate_id_fk" FOREIGN KEY ("source_estimate_id") REFERENCES "public"."estimate"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_bay_id_bay_id_fk" FOREIGN KEY ("bay_id") REFERENCES "public"."bay"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_engineer_staff_id_staff_id_fk" FOREIGN KEY ("engineer_staff_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_line" ADD CONSTRAINT "work_order_line_work_order_id_work_order_id_fk" FOREIGN KEY ("work_order_id") REFERENCES "public"."work_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_line" ADD CONSTRAINT "work_order_line_garage_service_id_garage_service_id_fk" FOREIGN KEY ("garage_service_id") REFERENCES "public"."garage_service"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_line" ADD CONSTRAINT "work_order_line_part_id_part_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."part"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_recommendation" ADD CONSTRAINT "work_order_recommendation_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_recommendation" ADD CONSTRAINT "work_order_recommendation_work_order_id_work_order_id_fk" FOREIGN KEY ("work_order_id") REFERENCES "public"."work_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_recommendation" ADD CONSTRAINT "work_order_recommendation_vehicle_id_vehicle_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicle"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_recommendation" ADD CONSTRAINT "work_order_recommendation_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_task" ADD CONSTRAINT "work_order_task_work_order_id_work_order_id_fk" FOREIGN KEY ("work_order_id") REFERENCES "public"."work_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_task" ADD CONSTRAINT "work_order_task_assignee_staff_id_staff_id_fk" FOREIGN KEY ("assignee_staff_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_order_task" ADD CONSTRAINT "work_order_task_source_inspection_item_id_inspection_item_id_fk" FOREIGN KEY ("source_inspection_item_id") REFERENCES "public"."inspection_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part" ADD CONSTRAINT "part_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part" ADD CONSTRAINT "part_category_id_part_category_master_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."part_category_master"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part" ADD CONSTRAINT "part_brand_id_part_brand_master_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."part_brand_master"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_compatibility" ADD CONSTRAINT "part_compatibility_part_id_part_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."part"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_compatibility" ADD CONSTRAINT "part_compatibility_vehicle_model_id_vehicle_model_id_fk" FOREIGN KEY ("vehicle_model_id") REFERENCES "public"."vehicle_model"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_supplier_id_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_work_order_id_work_order_id_fk" FOREIGN KEY ("work_order_id") REFERENCES "public"."work_order"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_approved_by_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_line" ADD CONSTRAINT "purchase_order_line_purchase_order_id_purchase_order_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_line" ADD CONSTRAINT "purchase_order_line_part_id_part_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."part"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_level" ADD CONSTRAINT "stock_level_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_level" ADD CONSTRAINT "stock_level_part_id_part_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."part"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_level" ADD CONSTRAINT "stock_level_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branch"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_part_id_part_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."part"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_customer_id_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_vehicle_id_vehicle_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicle"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_place_of_supply_state_id_state_id_fk" FOREIGN KEY ("place_of_supply_state_id") REFERENCES "public"."state"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_issued_by_user_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_line" ADD CONSTRAINT "invoice_line_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_line" ADD CONSTRAINT "invoice_line_garage_service_id_garage_service_id_fk" FOREIGN KEY ("garage_service_id") REFERENCES "public"."garage_service"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_line" ADD CONSTRAINT "invoice_line_part_id_part_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."part"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_branch_id_branch_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branch"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_customer_id_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_received_by_user_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocation" ADD CONSTRAINT "payment_allocation_payment_id_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocation" ADD CONSTRAINT "payment_allocation_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_sequence" ADD CONSTRAINT "document_sequence_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE UNIQUE INDEX "city_state_name_uq" ON "city" USING btree ("state_id","name");--> statement-breakpoint
CREATE INDEX "part_brand_master_oem_idx" ON "part_brand_master" USING btree ("is_oem");--> statement-breakpoint
CREATE UNIQUE INDEX "service_master_category_name_uq" ON "service_master" USING btree ("category_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "vehicle_model_make_name_uq" ON "vehicle_model" USING btree ("make_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "vehicle_variant_model_name_fuel_tx_uq" ON "vehicle_variant" USING btree ("model_id","name","fuel","transmission");--> statement-breakpoint
CREATE UNIQUE INDEX "bay_branch_name_uq" ON "bay" USING btree ("branch_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "branch_garage_code_uq" ON "branch" USING btree ("garage_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "branch_garage_primary_uq" ON "branch" USING btree ("garage_id") WHERE "branch"."is_primary" and "branch"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "garage_status_idx" ON "garage" USING btree ("status");--> statement-breakpoint
CREATE INDEX "garage_addon_garage_idx" ON "garage_addon" USING btree ("garage_id");--> statement-breakpoint
CREATE INDEX "garage_change_request_status_idx" ON "garage_change_request" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "garage_service_garage_idx" ON "garage_service" USING btree ("garage_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "garage_service_master_uq" ON "garage_service" USING btree ("garage_id","service_master_id") WHERE "garage_service"."service_master_id" is not null and "garage_service"."branch_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "garage_service_branch_master_uq" ON "garage_service" USING btree ("garage_id","branch_id","service_master_id") WHERE "garage_service"."service_master_id" is not null and "garage_service"."branch_id" is not null;--> statement-breakpoint
CREATE INDEX "garage_subscription_garage_idx" ON "garage_subscription" USING btree ("garage_id","current_period_end");--> statement-breakpoint
CREATE UNIQUE INDEX "garage_subscription_live_uq" ON "garage_subscription" USING btree ("garage_id") WHERE "garage_subscription"."status" in ('trialing','active','past_due');--> statement-breakpoint
CREATE UNIQUE INDEX "role_garage_key_uq" ON "role" USING btree ("garage_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_garage_code_uq" ON "staff" USING btree ("garage_id","employee_code");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_garage_user_uq" ON "staff" USING btree ("garage_id","user_id") WHERE "staff"."user_id" is not null;--> statement-breakpoint
CREATE INDEX "staff_garage_status_idx" ON "staff" USING btree ("garage_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_attendance_staff_day_uq" ON "staff_attendance" USING btree ("staff_id","day");--> statement-breakpoint
CREATE INDEX "staff_attendance_garage_day_idx" ON "staff_attendance" USING btree ("garage_id","day");--> statement-breakpoint
CREATE INDEX "staff_branch_branch_idx" ON "staff_branch" USING btree ("branch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tax_rate_garage_category_uq" ON "tax_rate" USING btree ("garage_id","category");--> statement-breakpoint
CREATE UNIQUE INDEX "customer_garage_code_uq" ON "customer" USING btree ("garage_id","code");--> statement-breakpoint
CREATE INDEX "customer_garage_phone_idx" ON "customer" USING btree ("garage_id","phone");--> statement-breakpoint
CREATE INDEX "customer_garage_name_idx" ON "customer" USING btree ("garage_id","name");--> statement-breakpoint
CREATE INDEX "customer_garage_created_idx" ON "customer" USING btree ("garage_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "vehicle_garage_reg_uq" ON "vehicle" USING btree ("garage_id","registration_key") WHERE "vehicle"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "vehicle_qr_token_uq" ON "vehicle" USING btree ("qr_token");--> statement-breakpoint
CREATE INDEX "vehicle_garage_customer_idx" ON "vehicle" USING btree ("garage_id","customer_id");--> statement-breakpoint
CREATE INDEX "vehicle_garage_insurance_idx" ON "vehicle" USING btree ("garage_id","insurance_expiry");--> statement-breakpoint
CREATE INDEX "vehicle_garage_puc_idx" ON "vehicle" USING btree ("garage_id","puc_expiry");--> statement-breakpoint
CREATE INDEX "vehicle_ownership_vehicle_idx" ON "vehicle_ownership" USING btree ("vehicle_id","from_at");--> statement-breakpoint
CREATE INDEX "delivery_garage_status_idx" ON "delivery" USING btree ("garage_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "estimate_garage_number_version_uq" ON "estimate" USING btree ("garage_id","number","version");--> statement-breakpoint
CREATE UNIQUE INDEX "estimate_job_current_uq" ON "estimate" USING btree ("job_id") WHERE "estimate"."is_current";--> statement-breakpoint
CREATE INDEX "estimate_line_estimate_idx" ON "estimate_line" USING btree ("estimate_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "gate_pass_garage_number_uq" ON "gate_pass" USING btree ("garage_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "gate_pass_scan_token_uq" ON "gate_pass" USING btree ("scan_token");--> statement-breakpoint
CREATE INDEX "gate_pass_delivery_idx" ON "gate_pass" USING btree ("delivery_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inspection_garage_number_uq" ON "inspection" USING btree ("garage_id","number");--> statement-breakpoint
CREATE INDEX "inspection_job_idx" ON "inspection" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "inspection_item_inspection_idx" ON "inspection_item" USING btree ("inspection_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "job_garage_number_uq" ON "job" USING btree ("garage_id","job_number");--> statement-breakpoint
CREATE INDEX "job_branch_stage_idx" ON "job" USING btree ("garage_id","branch_id","stage","checked_in_at");--> statement-breakpoint
CREATE INDEX "job_vehicle_idx" ON "job" USING btree ("vehicle_id","checked_in_at");--> statement-breakpoint
CREATE INDEX "job_customer_idx" ON "job" USING btree ("customer_id","checked_in_at");--> statement-breakpoint
CREATE INDEX "job_event_job_idx" ON "job_event" USING btree ("job_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "qc_check_wo_attempt_uq" ON "qc_check" USING btree ("work_order_id","attempt");--> statement-breakpoint
CREATE INDEX "qc_check_garage_idx" ON "qc_check" USING btree ("garage_id","checked_at");--> statement-breakpoint
CREATE INDEX "qc_check_item_check_idx" ON "qc_check_item" USING btree ("qc_check_id");--> statement-breakpoint
CREATE INDEX "rwr_case_garage_reason_idx" ON "rwr_case" USING btree ("garage_id","reason","created_at");--> statement-breakpoint
CREATE INDEX "rwr_case_garage_follow_idx" ON "rwr_case" USING btree ("garage_id","follow_up_status");--> statement-breakpoint
CREATE UNIQUE INDEX "work_order_garage_number_uq" ON "work_order" USING btree ("garage_id","number");--> statement-breakpoint
CREATE INDEX "work_order_job_idx" ON "work_order" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "work_order_garage_status_idx" ON "work_order" USING btree ("garage_id","status","expected_delivery_at");--> statement-breakpoint
CREATE INDEX "work_order_engineer_idx" ON "work_order" USING btree ("engineer_staff_id","status");--> statement-breakpoint
CREATE INDEX "work_order_line_wo_idx" ON "work_order_line" USING btree ("work_order_id","sort_order");--> statement-breakpoint
CREATE INDEX "work_order_line_part_idx" ON "work_order_line" USING btree ("part_id");--> statement-breakpoint
CREATE INDEX "wo_recommendation_vehicle_idx" ON "work_order_recommendation" USING btree ("vehicle_id","resolved_job_id");--> statement-breakpoint
CREATE INDEX "work_order_task_wo_idx" ON "work_order_task" USING btree ("work_order_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "part_garage_number_uq" ON "part" USING btree ("garage_id","part_number") WHERE "part"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "part_garage_name_idx" ON "part" USING btree ("garage_id","name");--> statement-breakpoint
CREATE INDEX "part_garage_category_idx" ON "part" USING btree ("garage_id","category");--> statement-breakpoint
CREATE INDEX "part_compat_model_idx" ON "part_compatibility" USING btree ("vehicle_model_id");--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_order_garage_number_uq" ON "purchase_order" USING btree ("garage_id","number");--> statement-breakpoint
CREATE INDEX "purchase_order_garage_status_idx" ON "purchase_order" USING btree ("garage_id","status","expected_date");--> statement-breakpoint
CREATE INDEX "purchase_order_supplier_idx" ON "purchase_order" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "purchase_order_line_po_idx" ON "purchase_order_line" USING btree ("purchase_order_id");--> statement-breakpoint
CREATE INDEX "stock_level_garage_branch_idx" ON "stock_level" USING btree ("garage_id","branch_id");--> statement-breakpoint
CREATE INDEX "stock_movement_part_idx" ON "stock_movement" USING btree ("part_id","branch_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_movement_garage_created_idx" ON "stock_movement" USING btree ("garage_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_movement_ref_idx" ON "stock_movement" USING btree ("ref_type","ref_id");--> statement-breakpoint
CREATE INDEX "supplier_garage_name_idx" ON "supplier" USING btree ("garage_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_garage_number_uq" ON "invoice" USING btree ("garage_id","number") WHERE "invoice"."number" is not null;--> statement-breakpoint
CREATE INDEX "invoice_garage_payment_idx" ON "invoice" USING btree ("garage_id","payment_status","due_date");--> statement-breakpoint
CREATE INDEX "invoice_garage_issued_idx" ON "invoice" USING btree ("garage_id","issued_at");--> statement-breakpoint
CREATE INDEX "invoice_customer_idx" ON "invoice" USING btree ("customer_id","issued_at");--> statement-breakpoint
CREATE INDEX "invoice_job_idx" ON "invoice" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "invoice_line_invoice_idx" ON "invoice_line" USING btree ("invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_garage_receipt_uq" ON "payment" USING btree ("garage_id","receipt_number");--> statement-breakpoint
CREATE INDEX "payment_garage_received_idx" ON "payment" USING btree ("garage_id","received_at");--> statement-breakpoint
CREATE INDEX "payment_customer_idx" ON "payment" USING btree ("customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_allocation_uq" ON "payment_allocation" USING btree ("payment_id","invoice_id");--> statement-breakpoint
CREATE INDEX "payment_allocation_invoice_idx" ON "payment_allocation" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "activity_log_garage_created_idx" ON "activity_log" USING btree ("garage_id","created_at");--> statement-breakpoint
CREATE INDEX "activity_log_entity_idx" ON "activity_log" USING btree ("entity_type","entity_id","created_at");--> statement-breakpoint
CREATE INDEX "attachment_owner_idx" ON "attachment" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "notification_user_unread_idx" ON "notification" USING btree ("user_id","read_at","created_at");