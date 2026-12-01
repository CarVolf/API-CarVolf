CREATE INDEX "vehicle_garage_created_idx" ON "vehicle" USING btree ("garage_id","created_at") WHERE "vehicle"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "estimate_garage_current_created_idx" ON "estimate" USING btree ("garage_id","created_at","id") WHERE "estimate"."is_current";--> statement-breakpoint
CREATE INDEX "inspection_garage_status_created_idx" ON "inspection" USING btree ("garage_id","status","created_at" DESC NULLS FIRST,"id");--> statement-breakpoint
CREATE INDEX "job_event_ready_idx" ON "job_event" USING btree ("job_id","created_at") WHERE "job_event"."type" = 'stage_changed' and "job_event"."data" ->> 'to' = 'ready_for_delivery';--> statement-breakpoint
CREATE INDEX "work_order_garage_created_idx" ON "work_order" USING btree ("garage_id","created_at","id");--> statement-breakpoint
CREATE INDEX "work_order_garage_completed_idx" ON "work_order" USING btree ("garage_id","completed_at") WHERE "work_order"."completed_at" is not null;--> statement-breakpoint
CREATE INDEX "invoice_garage_branch_doc_date_idx" ON "invoice" USING btree ("garage_id","branch_id",coalesce("issued_at", "created_at"),"id");--> statement-breakpoint
CREATE INDEX "invoice_garage_branch_open_due_idx" ON "invoice" USING btree ("garage_id","branch_id","due_date") WHERE "invoice"."status" = 'issued' and "invoice"."total" - "invoice"."amount_paid" > 0;--> statement-breakpoint
CREATE INDEX "notification_user_garage_created_idx" ON "notification" USING btree ("user_id","garage_id","created_at","id");