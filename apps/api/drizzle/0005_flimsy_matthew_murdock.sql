CREATE TABLE "briefs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" text NOT NULL,
	"business_name" text NOT NULL,
	"offer" text NOT NULL,
	"goal" text NOT NULL,
	"audience_areas" jsonb NOT NULL,
	"audience_age_min" integer NOT NULL,
	"audience_age_max" integer NOT NULL,
	"audience_interests" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"budget" integer NOT NULL,
	"duration_days" integer NOT NULL,
	"key_message" text NOT NULL,
	"tone" text NOT NULL,
	"created_by_user_id" uuid,
	"staff_approved_by_user_id" uuid,
	"staff_approved_at" timestamp with time zone,
	"client_decision" text,
	"client_decided_by_user_id" uuid,
	"client_decided_at" timestamp with time zone,
	"client_comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_briefs_version_positive" CHECK ("briefs"."version" > 0),
	CONSTRAINT "chk_briefs_status" CHECK ("briefs"."status" IN ('draft', 'staff_review', 'client_review', 'changes_requested', 'approved')),
	CONSTRAINT "chk_briefs_audience_age_min" CHECK ("briefs"."audience_age_min" >= 13 AND "briefs"."audience_age_min" <= 65),
	CONSTRAINT "chk_briefs_audience_age_max" CHECK ("briefs"."audience_age_max" >= 13 AND "briefs"."audience_age_max" <= 65),
	CONSTRAINT "chk_briefs_audience_age_range" CHECK ("briefs"."audience_age_min" <= "briefs"."audience_age_max"),
	CONSTRAINT "chk_briefs_budget_non_negative" CHECK ("briefs"."budget" >= 0),
	CONSTRAINT "chk_briefs_duration_days_positive" CHECK ("briefs"."duration_days" > 0),
	CONSTRAINT "chk_briefs_client_decision" CHECK ("briefs"."client_decision" IS NULL OR "briefs"."client_decision" IN ('approved', 'changes_requested')),
	CONSTRAINT "chk_briefs_client_comment_required" CHECK ("briefs"."client_decision" IS NULL OR "briefs"."client_decision" <> 'changes_requested' OR ("briefs"."client_comment" IS NOT NULL AND length(btrim("briefs"."client_comment")) > 0))
);
--> statement-breakpoint
CREATE TABLE "client_facts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversation_reads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"conversation_id" uuid NOT NULL,
	"staff_user_id" uuid NOT NULL,
	"last_read_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"state" text NOT NULL,
	"handler_user_id" uuid,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_conversations_channel" CHECK ("conversations"."channel" IN ('website', 'whatsapp', 'messenger', 'instagram')),
	CONSTRAINT "chk_conversations_state" CHECK ("conversations"."state" IN ('ai_handling', 'staff_handling')),
	CONSTRAINT "chk_conversations_staff_handler" CHECK (("conversations"."state" = 'staff_handling') = ("conversations"."handler_user_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "knowledge_facts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"campaign_id" uuid,
	"statement" text NOT NULL,
	"source" text NOT NULL,
	"created_by_user_id" uuid,
	"learned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_knowledge_facts_statement_non_blank" CHECK (length(btrim("knowledge_facts"."statement")) > 0),
	CONSTRAINT "chk_knowledge_facts_source" CHECK ("knowledge_facts"."source" IN ('chat', 'brief', 'campaign'))
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"conversation_id" uuid NOT NULL,
	"author" text NOT NULL,
	"staff_user_id" uuid,
	"text" text NOT NULL,
	"quick_replies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_messages_author" CHECK ("messages"."author" IN ('client', 'ai', 'staff', 'system')),
	CONSTRAINT "chk_messages_staff_author" CHECK (("messages"."author" = 'staff') = ("messages"."staff_user_id" IS NOT NULL)),
	CONSTRAINT "chk_messages_text_non_blank" CHECK (length(btrim("messages"."text")) > 0)
);
--> statement-breakpoint
ALTER TABLE "briefs" ADD CONSTRAINT "briefs_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "briefs" ADD CONSTRAINT "briefs_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "briefs" ADD CONSTRAINT "briefs_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "briefs" ADD CONSTRAINT "briefs_staff_approved_by_user_id_user_id_fk" FOREIGN KEY ("staff_approved_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "briefs" ADD CONSTRAINT "briefs_client_decided_by_user_id_user_id_fk" FOREIGN KEY ("client_decided_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_facts" ADD CONSTRAINT "client_facts_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_reads" ADD CONSTRAINT "conversation_reads_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_reads" ADD CONSTRAINT "conversation_reads_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_reads" ADD CONSTRAINT "conversation_reads_staff_user_id_user_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_handler_user_id_user_id_fk" FOREIGN KEY ("handler_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_facts" ADD CONSTRAINT "knowledge_facts_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_facts" ADD CONSTRAINT "knowledge_facts_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_facts" ADD CONSTRAINT "knowledge_facts_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_staff_user_id_user_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_briefs_campaign_version" ON "briefs" USING btree ("campaign_id","version");--> statement-breakpoint
CREATE INDEX "idx_briefs_organisation_id" ON "briefs" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_briefs_status" ON "briefs" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_client_facts_organisation_id" ON "client_facts" USING btree ("organisation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_conversation_reads_conversation_staff" ON "conversation_reads" USING btree ("conversation_id","staff_user_id");--> statement-breakpoint
CREATE INDEX "idx_conversation_reads_organisation_id" ON "conversation_reads" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_conversation_reads_staff_user_id" ON "conversation_reads" USING btree ("staff_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_conversations_organisation_channel" ON "conversations" USING btree ("organisation_id","channel");--> statement-breakpoint
CREATE INDEX "idx_conversations_organisation_id" ON "conversations" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_conversations_handler_user_id" ON "conversations" USING btree ("handler_user_id");--> statement-breakpoint
CREATE INDEX "idx_conversations_last_message_id" ON "conversations" USING btree ("last_message_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_conversations_channel_state" ON "conversations" USING btree ("channel","state");--> statement-breakpoint
CREATE INDEX "idx_knowledge_facts_organisation_id" ON "knowledge_facts" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_knowledge_facts_campaign_id" ON "knowledge_facts" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "idx_knowledge_facts_organisation_learned_at" ON "knowledge_facts" USING btree ("organisation_id","learned_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "idx_messages_organisation_id" ON "messages" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_messages_conversation_sent_id" ON "messages" USING btree ("conversation_id","sent_at","id");--> statement-breakpoint
CREATE INDEX "idx_messages_staff_user_id" ON "messages" USING btree ("staff_user_id");