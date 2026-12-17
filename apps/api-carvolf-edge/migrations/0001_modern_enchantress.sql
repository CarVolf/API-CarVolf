ALTER TABLE `job` ADD `brought_by_customer_id` text REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE set null;--> statement-breakpoint
ALTER TABLE `job` ADD `brought_by_name` text;--> statement-breakpoint
ALTER TABLE `job` ADD `brought_by_phone` text;--> statement-breakpoint
ALTER TABLE `job` ADD `brought_by_relation` text;--> statement-breakpoint
ALTER TABLE `job` ADD `brought_by_authorized` integer;--> statement-breakpoint
ALTER TABLE `part` ADD `is_available` integer DEFAULT true NOT NULL;