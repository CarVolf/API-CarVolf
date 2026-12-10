CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_user_id_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `device` (
	`id` text PRIMARY KEY NOT NULL,
	`principal` text NOT NULL,
	`principal_id` text NOT NULL,
	`app` text NOT NULL,
	`install_id` text NOT NULL,
	`platform` text NOT NULL,
	`model` text,
	`os_version` text,
	`app_version` text,
	`push_provider` text,
	`push_token` text,
	`push_token_updated_at` integer,
	`last_seen_at` integer,
	`last_ip_prefix` text,
	`revoked_at` integer,
	`revoked_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `device_principal_install_uq` ON `device` (`principal`,`principal_id`,`install_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `device_push_token_uq` ON `device` (`push_token`) WHERE "device"."push_token" is not null;--> statement-breakpoint
CREATE TABLE `rate_limit` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`count` integer NOT NULL,
	`last_request` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rate_limit_key_unique` ON `rate_limit` (`key`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	`app` text,
	`device_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`device_id`) REFERENCES `device`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_user_id_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE INDEX `session_user_app_idx` ON `session` (`user_id`,`app`);--> statement-breakpoint
CREATE INDEX `session_device_idx` ON `session` (`device_id`) WHERE "session"."device_id" is not null;--> statement-breakpoint
CREATE TABLE `two_factor` (
	`id` text PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	`backup_codes` text NOT NULL,
	`user_id` text NOT NULL,
	`verified` integer DEFAULT true,
	`failed_verification_count` integer DEFAULT 0,
	`locked_until` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `two_factor_user_id_idx` ON `two_factor` (`user_id`);--> statement-breakpoint
CREATE INDEX `two_factor_secret_idx` ON `two_factor` (`secret`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`phone` text,
	`recovery_email` text,
	`must_change_password` integer DEFAULT false NOT NULL,
	`two_factor_enabled` integer DEFAULT false NOT NULL,
	`date_of_birth` text,
	`gender` text,
	`department` text,
	`bio` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE TABLE `addon` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`unit` text NOT NULL,
	`price` integer NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `addon_code_unique` ON `addon` (`code`);--> statement-breakpoint
CREATE TABLE `city` (
	`id` text PRIMARY KEY NOT NULL,
	`state_id` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`state_id`) REFERENCES `state`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `city_state_name_uq` ON `city` (`state_id`,`name`);--> statement-breakpoint
CREATE TABLE `facility_master` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `facility_master_name_unique` ON `facility_master` (`name`);--> statement-breakpoint
CREATE INDEX `facility_master_sort_idx` ON `facility_master` (`sort_order`,`name`);--> statement-breakpoint
CREATE TABLE `fuel_master` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fuel_master_code_unique` ON `fuel_master` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `fuel_master_name_unique` ON `fuel_master` (`name`);--> statement-breakpoint
CREATE TABLE `inventory_master` (
	`id` text PRIMARY KEY NOT NULL,
	`part_number` text NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT 'part' NOT NULL,
	`category_id` text,
	`brand_id` text,
	`description` text,
	`unit` text DEFAULT 'nos' NOT NULL,
	`hsn_code` text,
	`tax_rate` integer DEFAULT 1800 NOT NULL,
	`mrp` integer,
	`selling_price` integer,
	`is_universal` integer DEFAULT false NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `part_category_master`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`brand_id`) REFERENCES `part_brand_master`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inventory_master_number_uq` ON `inventory_master` (upper("part_number"));--> statement-breakpoint
CREATE INDEX `inventory_master_name_idx` ON `inventory_master` (`name`);--> statement-breakpoint
CREATE INDEX `inventory_master_category_idx` ON `inventory_master` (`category_id`);--> statement-breakpoint
CREATE TABLE `inventory_master_fit` (
	`item_id` text NOT NULL,
	`vehicle_model_id` text NOT NULL,
	PRIMARY KEY(`item_id`, `vehicle_model_id`),
	FOREIGN KEY (`item_id`) REFERENCES `inventory_master`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`vehicle_model_id`) REFERENCES `vehicle_model`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `inventory_master_fit_model_idx` ON `inventory_master_fit` (`vehicle_model_id`);--> statement-breakpoint
CREATE TABLE `owner_email` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`subject` text NOT NULL,
	`audience` text NOT NULL,
	`recipients` integer DEFAULT 0 NOT NULL,
	`sent` integer DEFAULT 0 NOT NULL,
	`failed` integer DEFAULT 0 NOT NULL,
	`sent_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`sent_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `part_brand_master` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`is_oem` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `part_brand_master_name_unique` ON `part_brand_master` (`name`);--> statement-breakpoint
CREATE INDEX `part_brand_master_oem_idx` ON `part_brand_master` (`is_oem`);--> statement-breakpoint
CREATE TABLE `part_category_master` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`hsn_code` text,
	`default_tax_rate` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `part_category_master_name_unique` ON `part_category_master` (`name`);--> statement-breakpoint
CREATE TABLE `plan` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`price_monthly` integer,
	`price_yearly` integer,
	`max_branches` integer,
	`max_staff` integer,
	`max_vehicles_per_month` integer,
	`trial_days` integer DEFAULT 30 NOT NULL,
	`is_popular` integer DEFAULT false NOT NULL,
	`is_public` integer DEFAULT true NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_code_unique` ON `plan` (`code`);--> statement-breakpoint
CREATE TABLE `plan_addon` (
	`plan_id` text NOT NULL,
	`addon_id` text NOT NULL,
	PRIMARY KEY(`plan_id`, `addon_id`),
	FOREIGN KEY (`plan_id`) REFERENCES `plan`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`addon_id`) REFERENCES `addon`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `plan_addon_addon_idx` ON `plan_addon` (`addon_id`);--> statement-breakpoint
CREATE TABLE `plan_module` (
	`plan_id` text NOT NULL,
	`module_key` text NOT NULL,
	PRIMARY KEY(`plan_id`, `module_key`),
	FOREIGN KEY (`plan_id`) REFERENCES `plan`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `plan_service` (
	`plan_id` text NOT NULL,
	`service_id` text NOT NULL,
	PRIMARY KEY(`plan_id`, `service_id`),
	FOREIGN KEY (`plan_id`) REFERENCES `plan`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`service_id`) REFERENCES `service_master`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `platform_admin` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`role` text DEFAULT 'admin' NOT NULL,
	`areas` text DEFAULT '[]' NOT NULL,
	`platform_role_id` text,
	`status` text DEFAULT 'invited' NOT NULL,
	`invited_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`platform_role_id`) REFERENCES `platform_role`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`invited_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_admin_userId_unique` ON `platform_admin` (`user_id`);--> statement-breakpoint
CREATE TABLE `platform_role` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`areas` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_role_name_unique` ON `platform_role` (`name`);--> statement-breakpoint
CREATE TABLE `platform_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_by` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `service_category` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_category_name_unique` ON `service_category` (`name`);--> statement-breakpoint
CREATE TABLE `service_master` (
	`id` text PRIMARY KEY NOT NULL,
	`category_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`sac_code` text,
	`default_price` integer NOT NULL,
	`default_minutes` integer NOT NULL,
	`tax_rate` integer DEFAULT 1800 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `service_category`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_master_category_name_uq` ON `service_master` (`category_id`,`name`);--> statement-breakpoint
CREATE TABLE `service_master_part` (
	`id` text PRIMARY KEY NOT NULL,
	`service_id` text NOT NULL,
	`part_category_id` text NOT NULL,
	`quantity` integer DEFAULT '1' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`service_id`) REFERENCES `service_master`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`part_category_id`) REFERENCES `part_category_master`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_master_part_uq` ON `service_master_part` (`service_id`,`part_category_id`);--> statement-breakpoint
CREATE TABLE `state` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`code` text NOT NULL,
	`gst_code` text NOT NULL,
	`is_union_territory` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `state_name_unique` ON `state` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `state_code_unique` ON `state` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `state_gstCode_unique` ON `state` (`gst_code`);--> statement-breakpoint
CREATE TABLE `transmission_master` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transmission_master_code_unique` ON `transmission_master` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `transmission_master_name_unique` ON `transmission_master` (`name`);--> statement-breakpoint
CREATE TABLE `vehicle_make` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`segment` text DEFAULT 'mass_market' NOT NULL,
	`country` text,
	`logo_key` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`segment`) REFERENCES `vehicle_segment_master`(`code`) ON UPDATE cascade ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_make_name_unique` ON `vehicle_make` (`name`);--> statement-breakpoint
CREATE TABLE `vehicle_model` (
	`id` text PRIMARY KEY NOT NULL,
	`make_id` text NOT NULL,
	`name` text NOT NULL,
	`body_type` text,
	`launch_year` integer,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`make_id`) REFERENCES `vehicle_make`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_model_make_name_uq` ON `vehicle_model` (`make_id`,`name`);--> statement-breakpoint
CREATE TABLE `vehicle_segment_master` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_segment_master_code_unique` ON `vehicle_segment_master` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_segment_master_name_unique` ON `vehicle_segment_master` (`name`);--> statement-breakpoint
CREATE TABLE `vehicle_variant` (
	`id` text PRIMARY KEY NOT NULL,
	`model_id` text NOT NULL,
	`name` text NOT NULL,
	`fuel` text NOT NULL,
	`transmission` text NOT NULL,
	`engine_cc` integer,
	`battery_kwh` integer,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`model_id`) REFERENCES `vehicle_model`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`fuel`) REFERENCES `fuel_master`(`code`) ON UPDATE cascade ON DELETE restrict,
	FOREIGN KEY (`transmission`) REFERENCES `transmission_master`(`code`) ON UPDATE cascade ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_variant_model_name_fuel_tx_uq` ON `vehicle_variant` (`model_id`,`name`,`fuel`,`transmission`);--> statement-breakpoint
CREATE TABLE `bay` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT 'flat' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branch`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bay_branch_name_uq` ON `bay` (`branch_id`,`name`);--> statement-breakpoint
CREATE TABLE `branch` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`type` text,
	`is_primary` integer DEFAULT false NOT NULL,
	`gstin` text,
	`address_line1` text,
	`address_line2` text,
	`city_id` text,
	`state_id` text,
	`pincode` text,
	`phone` text,
	`email` text,
	`upi_id` text,
	`details` text DEFAULT '{}' NOT NULL,
	`manager_staff_id` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`city_id`) REFERENCES `city`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`state_id`) REFERENCES `state`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `branch_garage_code_uq` ON `branch` (`garage_id`,`code`) WHERE "branch"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `branch_garage_primary_uq` ON `branch` (`garage_id`) WHERE "branch"."is_primary" and "branch"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `change_request_file` (
	`id` text PRIMARY KEY NOT NULL,
	`request_id` text NOT NULL,
	`garage_id` text NOT NULL,
	`file_name` text NOT NULL,
	`content_type` text NOT NULL,
	`size` integer NOT NULL,
	`data` blob NOT NULL,
	`uploaded_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`request_id`) REFERENCES `garage_change_request`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`uploaded_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `change_request_file_requestId_unique` ON `change_request_file` (`request_id`);--> statement-breakpoint
CREATE TABLE `garage` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`legal_name` text,
	`type` text DEFAULT 'independent' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`gstin` text,
	`pan` text,
	`phone` text,
	`email` text,
	`website` text,
	`tagline` text,
	`description` text,
	`established_year` integer,
	`logo_key` text,
	`cover_key` text,
	`brand_color` text,
	`profile` text DEFAULT '{}' NOT NULL,
	`requires_approval` integer DEFAULT true NOT NULL,
	`approved_at` integer,
	`approved_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`approved_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "garage_brand_color_hex" CHECK("garage"."brand_color" is null or (length("garage"."brand_color") = 7 and "garage"."brand_color" glob '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `garage_code_unique` ON `garage` (`code`);--> statement-breakpoint
CREATE INDEX `garage_status_idx` ON `garage` (`status`);--> statement-breakpoint
CREATE TABLE `garage_addon` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`addon_id` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`starts_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`ends_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`addon_id`) REFERENCES `addon`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `garage_addon_garage_idx` ON `garage_addon` (`garage_id`);--> statement-breakpoint
CREATE TABLE `garage_change_request` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`field` text NOT NULL,
	`current_value` text,
	`requested_value` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`requested_by` text,
	`reviewed_by` text,
	`reviewed_at` integer,
	`review_note` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requested_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`reviewed_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `garage_change_request_status_idx` ON `garage_change_request` (`status`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `garage_change_request_pending_uq` ON `garage_change_request` (`garage_id`,`entity_type`,`entity_id`,`field`) WHERE "garage_change_request"."status" = 'pending';--> statement-breakpoint
CREATE TABLE `garage_module_override` (
	`garage_id` text NOT NULL,
	`module_key` text NOT NULL,
	`enabled` integer NOT NULL,
	`reason` text,
	`updated_by` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`garage_id`, `module_key`),
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `garage_service` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`branch_id` text,
	`service_master_id` text,
	`name` text NOT NULL,
	`category` text,
	`sac_code` text,
	`price` integer NOT NULL,
	`price_includes_tax` integer DEFAULT false NOT NULL,
	`price_may_vary` integer DEFAULT false NOT NULL,
	`minutes` integer NOT NULL,
	`tax_rate` integer DEFAULT 1800 NOT NULL,
	`warranty_days` integer,
	`is_member_only` integer DEFAULT false NOT NULL,
	`is_visible_to_customers` integer DEFAULT true NOT NULL,
	`is_featured` integer DEFAULT false NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branch`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`service_master_id`) REFERENCES `service_master`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `garage_service_garage_idx` ON `garage_service` (`garage_id`,`is_active`);--> statement-breakpoint
CREATE UNIQUE INDEX `garage_service_master_uq` ON `garage_service` (`garage_id`,`service_master_id`) WHERE "garage_service"."service_master_id" is not null and "garage_service"."branch_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `garage_service_branch_master_uq` ON `garage_service` (`garage_id`,`branch_id`,`service_master_id`) WHERE "garage_service"."service_master_id" is not null and "garage_service"."branch_id" is not null;--> statement-breakpoint
CREATE TABLE `garage_setting` (
	`garage_id` text NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`updated_by` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`garage_id`, `key`),
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `garage_subscription` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`cycle` text DEFAULT 'monthly' NOT NULL,
	`status` text DEFAULT 'trialing' NOT NULL,
	`seats` integer,
	`price` integer,
	`trial_ends_at` integer,
	`current_period_start` integer NOT NULL,
	`current_period_end` integer NOT NULL,
	`cancelled_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plan_id`) REFERENCES `plan`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `garage_subscription_garage_idx` ON `garage_subscription` (`garage_id`,`current_period_end`);--> statement-breakpoint
CREATE UNIQUE INDEX `garage_subscription_live_uq` ON `garage_subscription` (`garage_id`) WHERE "garage_subscription"."status" in ('trialing','active','past_due');--> statement-breakpoint
CREATE TABLE `holiday` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`day` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `holiday_garage_day_uq` ON `holiday` (`garage_id`,`day`);--> statement-breakpoint
CREATE TABLE `leave_request` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`staff_id` text NOT NULL,
	`type` text NOT NULL,
	`from_day` text NOT NULL,
	`to_day` text NOT NULL,
	`half_day` integer DEFAULT false NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`applied_by` text,
	`decided_by` text,
	`decided_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`staff_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`applied_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`decided_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `leave_request_garage_status_idx` ON `leave_request` (`garage_id`,`status`);--> statement-breakpoint
CREATE INDEX `leave_request_staff_idx` ON `leave_request` (`staff_id`,`from_day`);--> statement-breakpoint
CREATE TABLE `role` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`is_system` integer DEFAULT false NOT NULL,
	`permissions` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `role_garage_key_uq` ON `role` (`garage_id`,`key`);--> statement-breakpoint
CREATE TABLE `staff` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`user_id` text,
	`role_id` text,
	`employee_code` text NOT NULL,
	`name` text NOT NULL,
	`phone` text,
	`email` text,
	`department` text,
	`designation` text,
	`employment_type` text DEFAULT 'full_time' NOT NULL,
	`shift` text,
	`joining_date` text,
	`reporting_to_id` text,
	`salary` integer,
	`skills` text DEFAULT '[]' NOT NULL,
	`permission_overrides` text,
	`is_driver` integer DEFAULT false NOT NULL,
	`emergency_contact` text,
	`avatar_key` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staff_garage_code_uq` ON `staff` (`garage_id`,`employee_code`);--> statement-breakpoint
CREATE UNIQUE INDEX `staff_garage_user_uq` ON `staff` (`garage_id`,`user_id`) WHERE "staff"."user_id" is not null;--> statement-breakpoint
CREATE INDEX `staff_garage_status_idx` ON `staff` (`garage_id`,`status`);--> statement-breakpoint
CREATE TABLE `staff_attendance` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`staff_id` text NOT NULL,
	`day` text NOT NULL,
	`status` text NOT NULL,
	`check_in` integer,
	`check_out` integer,
	`late_minutes` integer DEFAULT 0 NOT NULL,
	`overtime_minutes` integer DEFAULT 0 NOT NULL,
	`source` text DEFAULT 'manager' NOT NULL,
	`check_out_source` text,
	`qr_verified` integer DEFAULT false NOT NULL,
	`check_in_distance_m` integer,
	`leave_type` text,
	`leave_request_id` text,
	`note` text,
	`marked_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`staff_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`leave_request_id`) REFERENCES `leave_request`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`marked_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staff_attendance_staff_day_uq` ON `staff_attendance` (`staff_id`,`day`);--> statement-breakpoint
CREATE INDEX `staff_attendance_garage_day_idx` ON `staff_attendance` (`garage_id`,`day`);--> statement-breakpoint
CREATE INDEX `staff_attendance_leave_request_idx` ON `staff_attendance` (`leave_request_id`);--> statement-breakpoint
CREATE TABLE `staff_branch` (
	`staff_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`is_home` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`staff_id`, `branch_id`),
	FOREIGN KEY (`staff_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branch`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `staff_branch_branch_idx` ON `staff_branch` (`branch_id`);--> statement-breakpoint
CREATE TABLE `support_access_code` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`code_hash` text NOT NULL,
	`created_by_user_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`expires_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`used_at` integer,
	`used_by_user_id` text,
	`support_grant_id` text,
	`revoked_at` integer,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`used_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`support_grant_id`) REFERENCES `support_grant`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `support_access_code_garage_created_idx` ON `support_access_code` (`garage_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `support_grant` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`admin_user_id` text,
	`reason` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`expires_at` integer NOT NULL,
	`ended_at` integer,
	`end_reason` text,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`admin_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `support_grant_admin_open_idx` ON `support_grant` (`admin_user_id`,`ended_at`);--> statement-breakpoint
CREATE INDEX `support_grant_garage_created_idx` ON `support_grant` (`garage_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `tax_rate` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`category` text NOT NULL,
	`hsn_sac` text,
	`rate` integer NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tax_rate_garage_category_uq` ON `tax_rate` (`garage_id`,`category`);--> statement-breakpoint
CREATE TABLE `customer` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`code` text NOT NULL,
	`type` text DEFAULT 'individual' NOT NULL,
	`name` text NOT NULL,
	`company_name` text,
	`phone` text NOT NULL,
	`whatsapp` text,
	`email` text,
	`date_of_birth` text,
	`gender` text,
	`gstin` text,
	`address_line1` text,
	`address_line2` text,
	`city_id` text,
	`state_id` text,
	`pincode` text,
	`preferred_channel` text DEFAULT 'whatsapp' NOT NULL,
	`referred_by_id` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`notes` text,
	`marketing_opt_in` text,
	`created_by` text,
	`row_version` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`city_id`) REFERENCES `city`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`state_id`) REFERENCES `state`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customer_garage_code_uq` ON `customer` (`garage_id`,`code`);--> statement-breakpoint
CREATE INDEX `customer_garage_phone_idx` ON `customer` (`garage_id`,`phone`);--> statement-breakpoint
CREATE INDEX `customer_garage_name_idx` ON `customer` (`garage_id`,`name`);--> statement-breakpoint
CREATE INDEX `customer_garage_created_idx` ON `customer` (`garage_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `vehicle` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`variant_id` text,
	`make` text NOT NULL,
	`model` text NOT NULL,
	`variant` text,
	`registration_no` text NOT NULL,
	`registration_key` text NOT NULL,
	`vin` text,
	`engine_no` text,
	`year` integer,
	`fuel` text,
	`transmission` text,
	`colour` text,
	`odometer_km` integer,
	`insurance_provider` text,
	`insurance_policy_no` text,
	`insurance_expiry` text,
	`puc_expiry` text,
	`rc_expiry` text,
	`warranty_expiry` text,
	`next_service_due` text,
	`next_service_km` integer,
	`qr_token` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`notes` text,
	`created_by` text,
	`row_version` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`variant_id`) REFERENCES `vehicle_variant`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`fuel`) REFERENCES `fuel_master`(`code`) ON UPDATE cascade ON DELETE restrict,
	FOREIGN KEY (`transmission`) REFERENCES `transmission_master`(`code`) ON UPDATE cascade ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_garage_reg_uq` ON `vehicle` (`garage_id`,`registration_key`) WHERE "vehicle"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_qr_token_uq` ON `vehicle` (`qr_token`);--> statement-breakpoint
CREATE INDEX `vehicle_garage_customer_idx` ON `vehicle` (`garage_id`,`customer_id`);--> statement-breakpoint
CREATE INDEX `vehicle_garage_insurance_idx` ON `vehicle` (`garage_id`,`insurance_expiry`);--> statement-breakpoint
CREATE INDEX `vehicle_garage_puc_idx` ON `vehicle` (`garage_id`,`puc_expiry`);--> statement-breakpoint
CREATE INDEX `vehicle_garage_created_idx` ON `vehicle` (`garage_id`,`created_at`) WHERE "vehicle"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `vehicle_ownership` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`vehicle_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`from_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`to_at` integer,
	`changed_by` text,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicle`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`changed_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `vehicle_ownership_vehicle_idx` ON `vehicle_ownership` (`vehicle_id`,`from_at`);--> statement-breakpoint
CREATE TABLE `delivery` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`job_id` text NOT NULL,
	`status` text DEFAULT 'ready' NOT NULL,
	`checklist` text DEFAULT '{}' NOT NULL,
	`delivered_at` integer,
	`delivered_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`delivered_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `delivery_jobId_unique` ON `delivery` (`job_id`);--> statement-breakpoint
CREATE INDEX `delivery_garage_status_idx` ON `delivery` (`garage_id`,`status`);--> statement-breakpoint
CREATE TABLE `estimate` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`job_id` text NOT NULL,
	`number` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`is_current` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`with_gst` integer DEFAULT true NOT NULL,
	`valid_until` integer,
	`subtotal` integer DEFAULT 0 NOT NULL,
	`discount` integer DEFAULT 0 NOT NULL,
	`tax_total` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`sent_at` integer,
	`decided_at` integer,
	`rejection_reason` text,
	`decided_channel` text,
	`decided_by_user_id` text,
	`decided_by_customer_account_id` text,
	`decided_version` integer,
	`decided_total` integer,
	`prepared_by` text,
	`row_version` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`decided_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`prepared_by`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `estimate_garage_number_version_uq` ON `estimate` (`garage_id`,`number`,`version`);--> statement-breakpoint
CREATE UNIQUE INDEX `estimate_job_current_uq` ON `estimate` (`job_id`) WHERE "estimate"."is_current";--> statement-breakpoint
CREATE INDEX `estimate_garage_current_created_idx` ON `estimate` (`garage_id`,`created_at`,`id`) WHERE "estimate"."is_current";--> statement-breakpoint
CREATE TABLE `estimate_line` (
	`id` text PRIMARY KEY NOT NULL,
	`estimate_id` text NOT NULL,
	`minutes` integer,
	`kind` text NOT NULL,
	`garage_service_id` text,
	`part_id` text,
	`description` text NOT NULL,
	`hsn_sac` text,
	`quantity` integer DEFAULT '1' NOT NULL,
	`unit` text DEFAULT 'nos' NOT NULL,
	`unit_price` integer NOT NULL,
	`discount` integer DEFAULT 0 NOT NULL,
	`tax_rate` integer DEFAULT 0 NOT NULL,
	`taxable_amount` integer NOT NULL,
	`tax_amount` integer DEFAULT 0 NOT NULL,
	`total` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`estimate_id`) REFERENCES `estimate`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`garage_service_id`) REFERENCES `garage_service`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`part_id`) REFERENCES `part`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `estimate_line_estimate_idx` ON `estimate_line` (`estimate_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `gate_pass` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`delivery_id` text NOT NULL,
	`number` text NOT NULL,
	`receiver_name` text NOT NULL,
	`receiver_phone` text NOT NULL,
	`relation` text DEFAULT 'owner' NOT NULL,
	`id_proof_type` text,
	`id_proof_last4` text,
	`odometer_out` integer,
	`fuel_out` text,
	`remarks` text,
	`scan_token` text NOT NULL,
	`otp_hash` text NOT NULL,
	`otp_expires_at` integer NOT NULL,
	`otp_attempts` integer DEFAULT 0 NOT NULL,
	`verified_at` integer,
	`verified_method` text,
	`verified_by` text,
	`revoked_at` integer,
	`issued_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`delivery_id`) REFERENCES `delivery`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`verified_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`issued_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gate_pass_garage_number_uq` ON `gate_pass` (`garage_id`,`number`);--> statement-breakpoint
CREATE UNIQUE INDEX `gate_pass_scan_token_uq` ON `gate_pass` (`scan_token`);--> statement-breakpoint
CREATE INDEX `gate_pass_delivery_idx` ON `gate_pass` (`delivery_id`);--> statement-breakpoint
CREATE TABLE `inspection` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`job_id` text NOT NULL,
	`number` text NOT NULL,
	`type` text DEFAULT 'pre_service' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`inspector_staff_id` text,
	`notes` text,
	`completed_at` integer,
	`row_version` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`inspector_staff_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inspection_garage_number_uq` ON `inspection` (`garage_id`,`number`);--> statement-breakpoint
CREATE INDEX `inspection_job_idx` ON `inspection` (`job_id`);--> statement-breakpoint
CREATE INDEX `inspection_garage_status_created_idx` ON `inspection` (`garage_id`,`status`,"created_at" desc,`id`);--> statement-breakpoint
CREATE TABLE `inspection_item` (
	`id` text PRIMARY KEY NOT NULL,
	`inspection_id` text NOT NULL,
	`section` text NOT NULL,
	`component` text NOT NULL,
	`result` text,
	`condition` text,
	`action` text,
	`part_id` text,
	`remarks` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`inspection_id`) REFERENCES `inspection`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`part_id`) REFERENCES `part`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `inspection_item_inspection_idx` ON `inspection_item` (`inspection_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `job` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`job_number` text NOT NULL,
	`customer_id` text NOT NULL,
	`vehicle_id` text NOT NULL,
	`source` text DEFAULT 'walk_in' NOT NULL,
	`stage` text DEFAULT 'checked_in' NOT NULL,
	`complaint` text,
	`odometer_in` integer,
	`fuel_in` text,
	`advisor_staff_id` text,
	`reopened_from_job_id` text,
	`checked_in_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`closed_at` integer,
	`idempotency_key` text,
	`created_by` text,
	`row_version` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branch`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicle`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`advisor_staff_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_garage_number_uq` ON `job` (`garage_id`,`job_number`);--> statement-breakpoint
CREATE INDEX `job_branch_stage_idx` ON `job` (`garage_id`,`branch_id`,`stage`,`checked_in_at`);--> statement-breakpoint
CREATE INDEX `job_vehicle_idx` ON `job` (`vehicle_id`,`checked_in_at`);--> statement-breakpoint
CREATE INDEX `job_customer_idx` ON `job` (`customer_id`,`checked_in_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `job_garage_idempotency_uq` ON `job` (`garage_id`,`idempotency_key`) WHERE "job"."idempotency_key" is not null;--> statement-breakpoint
CREATE TABLE `job_event` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`job_id` text NOT NULL,
	`type` text NOT NULL,
	`message` text,
	`data` text,
	`visibility` text DEFAULT 'internal' NOT NULL,
	`actor_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `job_event_job_idx` ON `job_event` (`job_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `job_event_ready_idx` ON `job_event` (`job_id`,`created_at`) WHERE "job_event"."type" = 'stage_changed' and "job_event"."data" ->> 'to' = 'ready_for_delivery';--> statement-breakpoint
CREATE TABLE `job_rating` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`job_id` text NOT NULL,
	`token` text NOT NULL,
	`service_rating` integer,
	`garage_rating` integer,
	`comment` text,
	`submitted_at` integer,
	`expires_at` integer,
	`wrong_attempts` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "job_rating_service_range" CHECK("job_rating"."service_rating" is null or "job_rating"."service_rating" between 1 and 5),
	CONSTRAINT "job_rating_garage_range" CHECK("job_rating"."garage_rating" is null or "job_rating"."garage_rating" between 1 and 5)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_rating_jobId_unique` ON `job_rating` (`job_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `job_rating_token_unique` ON `job_rating` (`token`);--> statement-breakpoint
CREATE INDEX `job_rating_garage_submitted_idx` ON `job_rating` (`garage_id`,`submitted_at`);--> statement-breakpoint
CREATE TABLE `qc_check` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`work_order_id` text NOT NULL,
	`attempt` integer DEFAULT 1 NOT NULL,
	`result` text,
	`score` integer,
	`inspector_staff_id` text,
	`notes` text,
	`checked_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`work_order_id`) REFERENCES `work_order`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`inspector_staff_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `qc_check_wo_attempt_uq` ON `qc_check` (`work_order_id`,`attempt`);--> statement-breakpoint
CREATE INDEX `qc_check_garage_idx` ON `qc_check` (`garage_id`,`checked_at`);--> statement-breakpoint
CREATE TABLE `qc_check_item` (
	`id` text PRIMARY KEY NOT NULL,
	`qc_check_id` text NOT NULL,
	`section` text NOT NULL,
	`item` text NOT NULL,
	`passed` integer,
	`remarks` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`qc_check_id`) REFERENCES `qc_check`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `qc_check_item_check_idx` ON `qc_check_item` (`qc_check_id`);--> statement-breakpoint
CREATE TABLE `rwr_case` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`job_id` text NOT NULL,
	`stage` text NOT NULL,
	`reason` text NOT NULL,
	`reason_note` text,
	`follow_up_status` text DEFAULT 'not_contacted' NOT NULL,
	`follow_up_notes` text,
	`follow_up_at` integer,
	`handed_back_at` integer,
	`returned_job_id` text,
	`raised_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`raised_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rwr_case_jobId_unique` ON `rwr_case` (`job_id`);--> statement-breakpoint
CREATE INDEX `rwr_case_garage_reason_idx` ON `rwr_case` (`garage_id`,`reason`,`created_at`);--> statement-breakpoint
CREATE INDEX `rwr_case_garage_follow_idx` ON `rwr_case` (`garage_id`,`follow_up_status`);--> statement-breakpoint
CREATE TABLE `work_order` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`job_id` text NOT NULL,
	`number` text NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`source_inspection_id` text,
	`source_estimate_id` text,
	`status` text DEFAULT 'received' NOT NULL,
	`bay_id` text,
	`engineer_staff_id` text,
	`instructions` text,
	`started_at` integer,
	`expected_delivery_at` integer,
	`completed_at` integer,
	`is_locked` integer DEFAULT false NOT NULL,
	`reopen_count` integer DEFAULT 0 NOT NULL,
	`estimated_total` integer DEFAULT 0 NOT NULL,
	`row_version` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_inspection_id`) REFERENCES `inspection`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`source_estimate_id`) REFERENCES `estimate`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`bay_id`) REFERENCES `bay`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`engineer_staff_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `work_order_garage_number_uq` ON `work_order` (`garage_id`,`number`);--> statement-breakpoint
CREATE INDEX `work_order_job_idx` ON `work_order` (`job_id`);--> statement-breakpoint
CREATE INDEX `work_order_garage_status_idx` ON `work_order` (`garage_id`,`status`,`expected_delivery_at`);--> statement-breakpoint
CREATE INDEX `work_order_engineer_idx` ON `work_order` (`engineer_staff_id`,`status`);--> statement-breakpoint
CREATE INDEX `work_order_garage_created_idx` ON `work_order` (`garage_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `work_order_garage_completed_idx` ON `work_order` (`garage_id`,`completed_at`) WHERE "work_order"."completed_at" is not null;--> statement-breakpoint
CREATE TABLE `work_order_inspection_point` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`work_order_id` text NOT NULL,
	`title` text NOT NULL,
	`result` text NOT NULL,
	`note` text,
	`photo_url` text,
	`created_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`work_order_id`) REFERENCES `work_order`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `wo_inspection_point_wo_idx` ON `work_order_inspection_point` (`work_order_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `work_order_line` (
	`id` text PRIMARY KEY NOT NULL,
	`work_order_id` text NOT NULL,
	`availability` text,
	`reserved_quantity` integer DEFAULT '0' NOT NULL,
	`kind` text NOT NULL,
	`garage_service_id` text,
	`part_id` text,
	`description` text NOT NULL,
	`hsn_sac` text,
	`quantity` integer DEFAULT '1' NOT NULL,
	`unit` text DEFAULT 'nos' NOT NULL,
	`unit_price` integer NOT NULL,
	`discount` integer DEFAULT 0 NOT NULL,
	`tax_rate` integer DEFAULT 0 NOT NULL,
	`taxable_amount` integer NOT NULL,
	`tax_amount` integer DEFAULT 0 NOT NULL,
	`total` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`work_order_id`) REFERENCES `work_order`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`garage_service_id`) REFERENCES `garage_service`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`part_id`) REFERENCES `part`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "wo_line_reserved_range" CHECK("work_order_line"."reserved_quantity" >= 0 and "work_order_line"."reserved_quantity" <= "work_order_line"."quantity")
);
--> statement-breakpoint
CREATE INDEX `work_order_line_wo_idx` ON `work_order_line` (`work_order_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `work_order_line_part_idx` ON `work_order_line` (`part_id`);--> statement-breakpoint
CREATE TABLE `work_order_recommendation` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`work_order_id` text NOT NULL,
	`vehicle_id` text NOT NULL,
	`text` text NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`due_km` integer,
	`due_date` integer,
	`resolved_job_id` text,
	`created_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`work_order_id`) REFERENCES `work_order`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicle`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `wo_recommendation_vehicle_idx` ON `work_order_recommendation` (`vehicle_id`,`resolved_job_id`);--> statement-breakpoint
CREATE TABLE `work_order_task` (
	`id` text PRIMARY KEY NOT NULL,
	`work_order_id` text NOT NULL,
	`title` text NOT NULL,
	`action` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`assignee_staff_id` text,
	`source_inspection_item_id` text,
	`estimated_minutes` integer,
	`completed_at` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`work_order_id`) REFERENCES `work_order`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assignee_staff_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`source_inspection_item_id`) REFERENCES `inspection_item`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `work_order_task_wo_idx` ON `work_order_task` (`work_order_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `garage_part_brand` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `garage_part_brand_name_uq` ON `garage_part_brand` (`garage_id`,lower("name"));--> statement-breakpoint
CREATE TABLE `garage_part_category` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`name` text NOT NULL,
	`hsn_code` text,
	`default_tax_rate` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `garage_part_category_name_uq` ON `garage_part_category` (`garage_id`,lower("name"));--> statement-breakpoint
CREATE TABLE `garage_service_part` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`garage_service_id` text NOT NULL,
	`part_id` text NOT NULL,
	`quantity` integer DEFAULT '1' NOT NULL,
	`master_part_id` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`updated_by` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`garage_service_id`) REFERENCES `garage_service`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`part_id`) REFERENCES `part`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`master_part_id`) REFERENCES `service_master_part`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "garage_service_part_qty_positive" CHECK("garage_service_part"."quantity" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `garage_service_part_uq` ON `garage_service_part` (`garage_service_id`,`part_id`);--> statement-breakpoint
CREATE INDEX `garage_service_part_garage_idx` ON `garage_service_part` (`garage_id`);--> statement-breakpoint
CREATE TABLE `part` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`part_number` text NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT 'part' NOT NULL,
	`category_id` text,
	`garage_category_id` text,
	`category` text,
	`brand_id` text,
	`garage_brand_id` text,
	`brand` text,
	`description` text,
	`unit` text DEFAULT 'nos' NOT NULL,
	`hsn_code` text,
	`tax_rate` integer DEFAULT 1800 NOT NULL,
	`purchase_price` integer,
	`selling_price` integer NOT NULL,
	`mrp` integer,
	`reorder_level` integer,
	`max_level` integer,
	`is_universal` integer DEFAULT false NOT NULL,
	`inventory_master_id` text,
	`image_keys` text DEFAULT '[]' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `part_category_master`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`garage_category_id`) REFERENCES `garage_part_category`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`brand_id`) REFERENCES `part_brand_master`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`garage_brand_id`) REFERENCES `garage_part_brand`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`inventory_master_id`) REFERENCES `inventory_master`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `part_garage_number_uq` ON `part` (`garage_id`,`part_number`) WHERE "part"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX `part_garage_name_idx` ON `part` (`garage_id`,`name`);--> statement-breakpoint
CREATE INDEX `part_garage_category_idx` ON `part` (`garage_id`,`category`);--> statement-breakpoint
CREATE UNIQUE INDEX `part_garage_inventory_master_uq` ON `part` (`garage_id`,`inventory_master_id`) WHERE "part"."deleted_at" is null and "part"."inventory_master_id" is not null;--> statement-breakpoint
CREATE TABLE `part_compatibility` (
	`part_id` text NOT NULL,
	`vehicle_model_id` text NOT NULL,
	PRIMARY KEY(`part_id`, `vehicle_model_id`),
	FOREIGN KEY (`part_id`) REFERENCES `part`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`vehicle_model_id`) REFERENCES `vehicle_model`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `part_compat_model_idx` ON `part_compatibility` (`vehicle_model_id`);--> statement-breakpoint
CREATE TABLE `purchase_order` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`number` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`work_order_id` text,
	`expected_date` text,
	`payment_terms_days` integer,
	`subtotal` integer DEFAULT 0 NOT NULL,
	`tax_total` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`created_by` text,
	`approved_by` text,
	`approved_at` integer,
	`idempotency_key` text,
	`row_version` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branch`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`supplier_id`) REFERENCES `supplier`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`work_order_id`) REFERENCES `work_order`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`approved_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `purchase_order_garage_number_uq` ON `purchase_order` (`garage_id`,`number`);--> statement-breakpoint
CREATE INDEX `purchase_order_garage_status_idx` ON `purchase_order` (`garage_id`,`status`,`expected_date`);--> statement-breakpoint
CREATE INDEX `purchase_order_supplier_idx` ON `purchase_order` (`supplier_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `purchase_order_garage_idempotency_uq` ON `purchase_order` (`garage_id`,`idempotency_key`) WHERE "purchase_order"."idempotency_key" is not null;--> statement-breakpoint
CREATE TABLE `purchase_order_line` (
	`id` text PRIMARY KEY NOT NULL,
	`purchase_order_id` text NOT NULL,
	`part_id` text NOT NULL,
	`quantity_ordered` integer NOT NULL,
	`quantity_received` integer DEFAULT '0' NOT NULL,
	`unit_cost` integer,
	`tax_rate` integer DEFAULT 1800 NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_order`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`part_id`) REFERENCES `part`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "po_line_received_le_ordered" CHECK("purchase_order_line"."quantity_received" <= "purchase_order_line"."quantity_ordered")
);
--> statement-breakpoint
CREATE INDEX `purchase_order_line_po_idx` ON `purchase_order_line` (`purchase_order_id`);--> statement-breakpoint
CREATE TABLE `stock_level` (
	`garage_id` text NOT NULL,
	`part_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`on_hand` integer DEFAULT '0' NOT NULL,
	`reserved` integer DEFAULT '0' NOT NULL,
	`rack` text,
	`shelf` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`part_id`, `branch_id`),
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`part_id`) REFERENCES `part`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branch`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "stock_level_reserved_nonneg" CHECK("stock_level"."reserved" >= 0)
);
--> statement-breakpoint
CREATE INDEX `stock_level_garage_branch_idx` ON `stock_level` (`garage_id`,`branch_id`);--> statement-breakpoint
CREATE TABLE `stock_movement` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`part_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`reason` text NOT NULL,
	`unit_cost` integer,
	`ref_type` text,
	`ref_id` text,
	`note` text,
	`created_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branch`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`part_id`) REFERENCES `part`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "stock_movement_nonzero" CHECK("stock_movement"."quantity" <> 0)
);
--> statement-breakpoint
CREATE INDEX `stock_movement_part_idx` ON `stock_movement` (`part_id`,`branch_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `stock_movement_garage_created_idx` ON `stock_movement` (`garage_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `stock_movement_ref_idx` ON `stock_movement` (`ref_type`,`ref_id`);--> statement-breakpoint
CREATE TABLE `supplier` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text,
	`gstin` text,
	`pan` text,
	`contact_person` text,
	`phone` text,
	`email` text,
	`address` text,
	`payment_terms_days` integer,
	`credit_limit` integer,
	`bank_details` text,
	`is_default` integer DEFAULT false NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `supplier_garage_name_idx` ON `supplier` (`garage_id`,`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `supplier_garage_name_lower_uq` ON `supplier` (`garage_id`,lower("name")) WHERE "supplier"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `invoice` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`job_id` text,
	`customer_id` text NOT NULL,
	`vehicle_id` text,
	`number` text,
	`kind` text DEFAULT 'tax_invoice' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`payment_status` text DEFAULT 'unpaid' NOT NULL,
	`financial_year` text,
	`seller_gstin` text,
	`customer_name` text NOT NULL,
	`customer_gstin` text,
	`billing_address` text,
	`place_of_supply_state_id` text,
	`is_inter_state` integer DEFAULT false NOT NULL,
	`reverse_charge` integer DEFAULT false NOT NULL,
	`subtotal` integer DEFAULT 0 NOT NULL,
	`discount` integer DEFAULT 0 NOT NULL,
	`taxable_amount` integer DEFAULT 0 NOT NULL,
	`cgst` integer DEFAULT 0 NOT NULL,
	`sgst` integer DEFAULT 0 NOT NULL,
	`igst` integer DEFAULT 0 NOT NULL,
	`round_off` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`amount_paid` integer DEFAULT 0 NOT NULL,
	`pay_later` integer DEFAULT false NOT NULL,
	`due_date` text,
	`notes` text,
	`terms` text,
	`issued_at` integer,
	`issued_by` text,
	`voided_at` integer,
	`void_reason` text,
	`idempotency_key` text,
	`row_version` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branch`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`job_id`) REFERENCES `job`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicle`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`place_of_supply_state_id`) REFERENCES `state`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`issued_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "invoice_paid_le_total" CHECK("invoice"."amount_paid" <= "invoice"."total")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_garage_number_uq` ON `invoice` (`garage_id`,`number`) WHERE "invoice"."number" is not null;--> statement-breakpoint
CREATE INDEX `invoice_garage_payment_idx` ON `invoice` (`garage_id`,`payment_status`,`due_date`);--> statement-breakpoint
CREATE INDEX `invoice_garage_issued_idx` ON `invoice` (`garage_id`,`issued_at`);--> statement-breakpoint
CREATE INDEX `invoice_customer_idx` ON `invoice` (`customer_id`,`issued_at`);--> statement-breakpoint
CREATE INDEX `invoice_job_idx` ON `invoice` (`job_id`);--> statement-breakpoint
CREATE INDEX `invoice_garage_branch_doc_date_idx` ON `invoice` (`garage_id`,`branch_id`,(case when "issued_at" is null then "created_at" else "issued_at" end),`id`);--> statement-breakpoint
CREATE INDEX `invoice_garage_branch_open_due_idx` ON `invoice` (`garage_id`,`branch_id`,`due_date`) WHERE "invoice"."status" = 'issued' and "invoice"."total" - "invoice"."amount_paid" > 0;--> statement-breakpoint
CREATE UNIQUE INDEX `invoice_garage_idempotency_uq` ON `invoice` (`garage_id`,`idempotency_key`) WHERE "invoice"."idempotency_key" is not null;--> statement-breakpoint
CREATE TABLE `invoice_line` (
	`id` text PRIMARY KEY NOT NULL,
	`invoice_id` text NOT NULL,
	`kind` text NOT NULL,
	`garage_service_id` text,
	`part_id` text,
	`description` text NOT NULL,
	`hsn_sac` text,
	`quantity` integer DEFAULT '1' NOT NULL,
	`unit` text DEFAULT 'nos' NOT NULL,
	`unit_price` integer NOT NULL,
	`discount` integer DEFAULT 0 NOT NULL,
	`taxable_amount` integer NOT NULL,
	`tax_rate` integer DEFAULT 0 NOT NULL,
	`cgst` integer DEFAULT 0 NOT NULL,
	`sgst` integer DEFAULT 0 NOT NULL,
	`igst` integer DEFAULT 0 NOT NULL,
	`total` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoice`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`garage_service_id`) REFERENCES `garage_service`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`part_id`) REFERENCES `part`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `invoice_line_invoice_idx` ON `invoice_line` (`invoice_id`);--> statement-breakpoint
CREATE TABLE `payment` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`receipt_number` text NOT NULL,
	`method` text NOT NULL,
	`amount` integer NOT NULL,
	`reference` text,
	`status` text DEFAULT 'received' NOT NULL,
	`received_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`received_by` text,
	`note` text,
	`idempotency_key` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branch`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`received_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "payment_amount_positive" CHECK("payment"."amount" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_garage_receipt_uq` ON `payment` (`garage_id`,`receipt_number`);--> statement-breakpoint
CREATE INDEX `payment_garage_received_idx` ON `payment` (`garage_id`,`received_at`);--> statement-breakpoint
CREATE INDEX `payment_customer_idx` ON `payment` (`customer_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payment_garage_idempotency_uq` ON `payment` (`garage_id`,`idempotency_key`) WHERE "payment"."idempotency_key" is not null;--> statement-breakpoint
CREATE TABLE `payment_allocation` (
	`id` text PRIMARY KEY NOT NULL,
	`payment_id` text NOT NULL,
	`invoice_id` text NOT NULL,
	`amount` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `payment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoice`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "payment_allocation_positive" CHECK("payment_allocation"."amount" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_allocation_uq` ON `payment_allocation` (`payment_id`,`invoice_id`);--> statement-breakpoint
CREATE INDEX `payment_allocation_invoice_idx` ON `payment_allocation` (`invoice_id`);--> statement-breakpoint
CREATE TABLE `activity_log` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text,
	`actor_id` text,
	`actor_label` text,
	`action` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text,
	`summary` text,
	`before` text,
	`after` text,
	`ip` text,
	`user_agent` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `activity_log_garage_created_idx` ON `activity_log` (`garage_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `activity_log_entity_idx` ON `activity_log` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `api_idempotency` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text,
	`principal` text NOT NULL,
	`principal_id` text NOT NULL,
	`key` text NOT NULL,
	`method` text NOT NULL,
	`route` text NOT NULL,
	`request_hash` text NOT NULL,
	`state` text DEFAULT 'in_progress' NOT NULL,
	`locked_until` integer NOT NULL,
	`response_status` integer,
	`response_body` text,
	`resource_type` text,
	`resource_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_idempotency_principal_key_uq` ON `api_idempotency` (`principal`,`principal_id`,`key`);--> statement-breakpoint
CREATE INDEX `api_idempotency_expires_idx` ON `api_idempotency` (`expires_at`);--> statement-breakpoint
CREATE TABLE `attachment` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`purpose` text,
	`storage_key` text NOT NULL,
	`file_name` text NOT NULL,
	`content_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`uploaded_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`uploaded_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `attachment_storageKey_unique` ON `attachment` (`storage_key`);--> statement-breakpoint
CREATE INDEX `attachment_owner_idx` ON `attachment` (`owner_type`,`owner_id`);--> statement-breakpoint
CREATE TABLE `document_sequence` (
	`garage_id` text NOT NULL,
	`kind` text NOT NULL,
	`period` text DEFAULT '' NOT NULL,
	`next_value` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`garage_id`, `kind`, `period`),
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `notification` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`severity` text DEFAULT 'info' NOT NULL,
	`title` text NOT NULL,
	`body` text,
	`entity_type` text,
	`entity_id` text,
	`read_at` integer,
	`resolved_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notification_user_unread_idx` ON `notification` (`user_id`,`read_at`,`created_at`);--> statement-breakpoint
CREATE INDEX `notification_user_garage_created_idx` ON `notification` (`user_id`,`garage_id`,`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `outbox_event` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text,
	`aggregate_type` text NOT NULL,
	`aggregate_id` text NOT NULL,
	`type` text NOT NULL,
	`schema_version` integer DEFAULT 1 NOT NULL,
	`payload` text NOT NULL,
	`actor_id` text,
	`request_id` text,
	`occurred_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`available_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`locked_until` integer,
	`last_error` text,
	`published_at` integer,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `outbox_event_pending_idx` ON `outbox_event` (`available_at`,`id`) WHERE "outbox_event"."published_at" is null;--> statement-breakpoint
CREATE INDEX `outbox_event_garage_aggregate_idx` ON `outbox_event` (`garage_id`,`aggregate_type`,`aggregate_id`,`id`);--> statement-breakpoint
CREATE INDEX `outbox_event_published_idx` ON `outbox_event` (`published_at`) WHERE "outbox_event"."published_at" is not null;--> statement-breakpoint
CREATE TABLE `push_delivery` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text,
	`notification_id` text,
	`outbox_event_id` text,
	`device_id` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`provider_message_id` text,
	`error` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`sent_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`notification_id`) REFERENCES `notification`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`outbox_event_id`) REFERENCES `outbox_event`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`device_id`) REFERENCES `device`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_delivery_event_device_uq` ON `push_delivery` (`outbox_event_id`,`device_id`) WHERE "push_delivery"."outbox_event_id" is not null;--> statement-breakpoint
CREATE INDEX `push_delivery_device_created_idx` ON `push_delivery` (`device_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `push_delivery_created_idx` ON `push_delivery` (`created_at`);--> statement-breakpoint
CREATE TABLE `security_event` (
	`id` text PRIMARY KEY NOT NULL,
	`event` text NOT NULL,
	`app` text NOT NULL,
	`user_id` text,
	`actor_id` text,
	`email_hash` text,
	`ip_prefix` text,
	`user_agent` text,
	`detail` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `security_event_user_created_idx` ON `security_event` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `security_event_created_idx` ON `security_event` (`created_at`);--> statement-breakpoint
CREATE TABLE `garage_backup` (
	`id` text PRIMARY KEY NOT NULL,
	`garage_id` text NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`format` integer NOT NULL,
	`schema_tag` text NOT NULL,
	`row_counts` text DEFAULT '{}' NOT NULL,
	`size_bytes` integer DEFAULT 0 NOT NULL,
	`data` blob,
	`drive_file_id` text,
	`drive_synced_at` integer,
	`error` text,
	`created_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `garage_backup_garage_created_idx` ON `garage_backup` (`garage_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `garage_backup_connection` (
	`garage_id` text PRIMARY KEY NOT NULL,
	`provider` text DEFAULT 'google_drive' NOT NULL,
	`account_email` text,
	`refresh_token_enc` text NOT NULL,
	`folder_id` text,
	`photos_folder_id` text,
	`last_error` text,
	`connected_by` text,
	`connected_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`connected_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `garage_backup_file` (
	`garage_id` text NOT NULL,
	`url_hash` text NOT NULL,
	`url` text NOT NULL,
	`drive_file_id` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`garage_id`, `url_hash`),
	FOREIGN KEY (`garage_id`) REFERENCES `garage`(`id`) ON UPDATE no action ON DELETE cascade
);
