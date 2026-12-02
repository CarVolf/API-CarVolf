ALTER TABLE "plan" ALTER COLUMN "trial_days" SET DEFAULT 30;--> statement-breakpoint
-- Plans still on the old 14-day default move to 30. Plans with any other trial length (0, or one set in the console) keep theirs; running trials are not changed.
UPDATE "plan" SET "trial_days" = 30, "updated_at" = now() WHERE "trial_days" = 14;
