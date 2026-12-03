ALTER TABLE "job_rating" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job_rating" ADD COLUMN "wrong_attempts" smallint DEFAULT 0 NOT NULL;