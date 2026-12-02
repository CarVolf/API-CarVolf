CREATE TABLE "plan_addon" (
	"plan_id" uuid NOT NULL,
	"addon_id" uuid NOT NULL,
	CONSTRAINT "plan_addon_plan_id_addon_id_pk" PRIMARY KEY("plan_id","addon_id")
);
--> statement-breakpoint
ALTER TABLE "plan_addon" ADD CONSTRAINT "plan_addon_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_addon" ADD CONSTRAINT "plan_addon_addon_id_addon_id_fk" FOREIGN KEY ("addon_id") REFERENCES "public"."addon"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plan_addon_addon_idx" ON "plan_addon" USING btree ("addon_id");--> statement-breakpoint
-- Existing plans keep offering every add-on they could be bought with before (add-ons were open to all plans).
INSERT INTO "plan_addon" ("plan_id", "addon_id") SELECT "plan"."id", "addon"."id" FROM "plan" CROSS JOIN "addon" WHERE "plan"."archived_at" IS NULL ON CONFLICT DO NOTHING;
