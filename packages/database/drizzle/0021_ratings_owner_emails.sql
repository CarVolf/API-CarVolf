CREATE TABLE "owner_email" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	"audience" jsonb NOT NULL,
	"recipients" integer DEFAULT 0 NOT NULL,
	"sent" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"sent_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_rating" (
	"id" uuid PRIMARY KEY NOT NULL,
	"garage_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"token" text NOT NULL,
	"service_rating" smallint,
	"garage_rating" smallint,
	"comment" text,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_rating_jobId_unique" UNIQUE("job_id"),
	CONSTRAINT "job_rating_token_unique" UNIQUE("token"),
	CONSTRAINT "job_rating_service_range" CHECK ("job_rating"."service_rating" is null or "job_rating"."service_rating" between 1 and 5),
	CONSTRAINT "job_rating_garage_range" CHECK ("job_rating"."garage_rating" is null or "job_rating"."garage_rating" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "owner_email" ADD CONSTRAINT "owner_email_sent_by_user_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_rating" ADD CONSTRAINT "job_rating_garage_id_garage_id_fk" FOREIGN KEY ("garage_id") REFERENCES "public"."garage"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_rating" ADD CONSTRAINT "job_rating_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_rating_garage_submitted_idx" ON "job_rating" USING btree ("garage_id","submitted_at");