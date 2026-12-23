CREATE TABLE "budget_plans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" text NOT NULL,
	"total_poisha" integer NOT NULL,
	"duration_days" integer NOT NULL,
	"expected_messages_low" integer NOT NULL,
	"expected_messages_high" integer NOT NULL,
	"allocations" jsonb NOT NULL,
	"research_points" jsonb NOT NULL,
	"competitor_notes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"assumptions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by_user_id" uuid,
	"staff_approved_by_user_id" uuid,
	"staff_approved_at" timestamp with time zone,
	"client_decision" text,
	"client_decided_by_user_id" uuid,
	"client_decided_at" timestamp with time zone,
	"client_comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_budget_plans_version_positive" CHECK ("budget_plans"."version" > 0),
	CONSTRAINT "chk_budget_plans_status" CHECK ("budget_plans"."status" IN ('draft', 'staff_review', 'client_review', 'changes_requested', 'approved')),
	CONSTRAINT "chk_budget_plans_total_poisha_non_negative" CHECK ("budget_plans"."total_poisha" >= 0),
	CONSTRAINT "chk_budget_plans_duration_positive" CHECK ("budget_plans"."duration_days" > 0),
	CONSTRAINT "chk_budget_plans_expected_messages_range" CHECK ("budget_plans"."expected_messages_low" >= 0 AND "budget_plans"."expected_messages_high" >= "budget_plans"."expected_messages_low"),
	CONSTRAINT "chk_budget_plans_allocations_non_empty" CHECK (jsonb_typeof("budget_plans"."allocations") = 'array' AND jsonb_array_length("budget_plans"."allocations") > 0),
	CONSTRAINT "chk_budget_plans_research_points_non_empty" CHECK (jsonb_typeof("budget_plans"."research_points") = 'array' AND jsonb_array_length("budget_plans"."research_points") > 0),
	CONSTRAINT "chk_budget_plans_competitor_notes_array" CHECK (jsonb_typeof("budget_plans"."competitor_notes") = 'array'),
	CONSTRAINT "chk_budget_plans_assumptions_array" CHECK (jsonb_typeof("budget_plans"."assumptions") = 'array'),
	CONSTRAINT "chk_budget_plans_staff_approval_fields" CHECK (("budget_plans"."staff_approved_by_user_id" IS NULL) = ("budget_plans"."staff_approved_at" IS NULL)),
	CONSTRAINT "chk_budget_plans_client_decision" CHECK ("budget_plans"."client_decision" IS NULL OR "budget_plans"."client_decision" IN ('approved', 'changes_requested')),
	CONSTRAINT "chk_budget_plans_client_decision_fields" CHECK (("budget_plans"."client_decision" IS NULL AND "budget_plans"."client_decided_by_user_id" IS NULL AND "budget_plans"."client_decided_at" IS NULL AND "budget_plans"."client_comment" IS NULL) OR ("budget_plans"."client_decision" = 'approved' AND "budget_plans"."client_decided_by_user_id" IS NOT NULL AND "budget_plans"."client_decided_at" IS NOT NULL AND "budget_plans"."client_comment" IS NULL) OR ("budget_plans"."client_decision" = 'changes_requested' AND "budget_plans"."client_decided_by_user_id" IS NOT NULL AND "budget_plans"."client_decided_at" IS NOT NULL AND "budget_plans"."client_comment" IS NOT NULL AND length(btrim("budget_plans"."client_comment")) > 0))
);
--> statement-breakpoint
ALTER TABLE "budget_plans" ADD CONSTRAINT "budget_plans_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_plans" ADD CONSTRAINT "budget_plans_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_plans" ADD CONSTRAINT "budget_plans_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_plans" ADD CONSTRAINT "budget_plans_staff_approved_by_user_id_user_id_fk" FOREIGN KEY ("staff_approved_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_plans" ADD CONSTRAINT "budget_plans_client_decided_by_user_id_user_id_fk" FOREIGN KEY ("client_decided_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_budget_plans_campaign_version" ON "budget_plans" USING btree ("campaign_id","version");--> statement-breakpoint
CREATE INDEX "idx_budget_plans_organisation_id" ON "budget_plans" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_budget_plans_campaign_id" ON "budget_plans" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "idx_budget_plans_org_status" ON "budget_plans" USING btree ("organisation_id","status");