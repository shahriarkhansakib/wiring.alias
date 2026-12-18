CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"name" text NOT NULL,
	"stage" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_campaigns_number_positive" CHECK ("campaigns"."number" > 0),
	CONSTRAINT "chk_campaigns_stage" CHECK ("campaigns"."stage" IN ('intake', 'brief', 'plan', 'creatives', 'publishing', 'live', 'results'))
);
--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_campaigns_organisation_number" ON "campaigns" USING btree ("organisation_id","number");--> statement-breakpoint
CREATE INDEX "idx_campaigns_organisation_id" ON "campaigns" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_campaigns_created_by_user_id" ON "campaigns" USING btree ("created_by_user_id");