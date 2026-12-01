ALTER TABLE "session" ADD COLUMN "app" text;--> statement-breakpoint
CREATE INDEX "session_user_app_idx" ON "session" USING btree ("user_id","app");