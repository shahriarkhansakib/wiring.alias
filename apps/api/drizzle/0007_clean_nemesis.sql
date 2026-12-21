CREATE TABLE "campaign_insights" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"summary" text NOT NULL,
	"findings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"recommendations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaign_metrics_snapshots" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"period_from" timestamp with time zone NOT NULL,
	"period_to" timestamp with time zone NOT NULL,
	"spend_poisha" integer NOT NULL,
	"impressions" integer NOT NULL,
	"clicks" integer NOT NULL,
	"messages" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_campaign_metrics_spend_non_negative" CHECK ("campaign_metrics_snapshots"."spend_poisha" >= 0),
	CONSTRAINT "chk_campaign_metrics_impressions_non_negative" CHECK ("campaign_metrics_snapshots"."impressions" >= 0),
	CONSTRAINT "chk_campaign_metrics_clicks_non_negative" CHECK ("campaign_metrics_snapshots"."clicks" >= 0),
	CONSTRAINT "chk_campaign_metrics_messages_non_negative" CHECK ("campaign_metrics_snapshots"."messages" >= 0),
	CONSTRAINT "chk_campaign_metrics_clicks_lte_impressions" CHECK ("campaign_metrics_snapshots"."clicks" <= "campaign_metrics_snapshots"."impressions"),
	CONSTRAINT "chk_campaign_metrics_period_order" CHECK ("campaign_metrics_snapshots"."period_from" <= "campaign_metrics_snapshots"."period_to")
);
--> statement-breakpoint
CREATE TABLE "meta_connections" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"status" text NOT NULL,
	"ad_account_name" text,
	"ad_account_id" text,
	"page_name" text,
	"connected_by_user_id" uuid,
	"connected_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_meta_connections_status" CHECK ("meta_connections"."status" IN ('not_connected', 'connected')),
	CONSTRAINT "chk_meta_connections_connected_fields" CHECK (("meta_connections"."status" = 'connected' AND "meta_connections"."ad_account_name" IS NOT NULL AND "meta_connections"."ad_account_id" IS NOT NULL AND "meta_connections"."page_name" IS NOT NULL AND "meta_connections"."connected_by_user_id" IS NOT NULL AND "meta_connections"."connected_at" IS NOT NULL) OR ("meta_connections"."status" = 'not_connected' AND "meta_connections"."ad_account_name" IS NULL AND "meta_connections"."ad_account_id" IS NULL AND "meta_connections"."page_name" IS NULL AND "meta_connections"."connected_by_user_id" IS NULL AND "meta_connections"."connected_at" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "post_analytics" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"impressions" integer NOT NULL,
	"reach" integer NOT NULL,
	"likes" integer NOT NULL,
	"comments" integer NOT NULL,
	"shares" integer NOT NULL,
	"clicks" integer NOT NULL,
	"timeline" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_post_analytics_impressions_non_negative" CHECK ("post_analytics"."impressions" >= 0),
	CONSTRAINT "chk_post_analytics_reach_non_negative" CHECK ("post_analytics"."reach" >= 0),
	CONSTRAINT "chk_post_analytics_likes_non_negative" CHECK ("post_analytics"."likes" >= 0),
	CONSTRAINT "chk_post_analytics_comments_non_negative" CHECK ("post_analytics"."comments" >= 0),
	CONSTRAINT "chk_post_analytics_shares_non_negative" CHECK ("post_analytics"."shares" >= 0),
	CONSTRAINT "chk_post_analytics_clicks_non_negative" CHECK ("post_analytics"."clicks" >= 0)
);
--> statement-breakpoint
CREATE TABLE "published_campaigns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"creative_set_id" uuid NOT NULL,
	"name" text NOT NULL,
	"status" text NOT NULL,
	"budget_poisha" integer NOT NULL,
	"published_by_user_id" uuid NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_published_campaigns_status" CHECK ("published_campaigns"."status" IN ('live', 'paused', 'ended')),
	CONSTRAINT "chk_published_campaigns_budget_non_negative" CHECK ("published_campaigns"."budget_poisha" >= 0)
);
--> statement-breakpoint
CREATE TABLE "published_posts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"content" text NOT NULL,
	"image_url" text,
	"status" text NOT NULL,
	"scheduled_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_published_posts_platform" CHECK ("published_posts"."platform" IN ('facebook', 'instagram')),
	CONSTRAINT "chk_published_posts_content_length" CHECK (char_length("published_posts"."content") >= 1 AND char_length("published_posts"."content") <= 2200),
	CONSTRAINT "chk_published_posts_image_url" CHECK ("published_posts"."image_url" IS NULL OR "published_posts"."image_url" LIKE '/demo/%' OR "published_posts"."image_url" LIKE 'https://%'),
	CONSTRAINT "chk_published_posts_status" CHECK ("published_posts"."status" IN ('scheduled', 'published', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "campaign_insights" ADD CONSTRAINT "campaign_insights_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_insights" ADD CONSTRAINT "campaign_insights_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_metrics_snapshots" ADD CONSTRAINT "campaign_metrics_snapshots_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_metrics_snapshots" ADD CONSTRAINT "campaign_metrics_snapshots_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meta_connections" ADD CONSTRAINT "meta_connections_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meta_connections" ADD CONSTRAINT "meta_connections_connected_by_user_id_user_id_fk" FOREIGN KEY ("connected_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_analytics" ADD CONSTRAINT "post_analytics_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_analytics" ADD CONSTRAINT "post_analytics_post_id_published_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."published_posts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "published_campaigns" ADD CONSTRAINT "published_campaigns_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "published_campaigns" ADD CONSTRAINT "published_campaigns_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "published_campaigns" ADD CONSTRAINT "published_campaigns_creative_set_id_creative_sets_id_fk" FOREIGN KEY ("creative_set_id") REFERENCES "public"."creative_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "published_campaigns" ADD CONSTRAINT "published_campaigns_published_by_user_id_user_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "published_posts" ADD CONSTRAINT "published_posts_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "published_posts" ADD CONSTRAINT "published_posts_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "published_posts" ADD CONSTRAINT "published_posts_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_campaign_insights_organisation_id" ON "campaign_insights" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_campaign_insights_campaign_id" ON "campaign_insights" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_campaign_metrics_campaign_period" ON "campaign_metrics_snapshots" USING btree ("campaign_id","period_from","period_to");--> statement-breakpoint
CREATE INDEX "idx_campaign_metrics_organisation_id" ON "campaign_metrics_snapshots" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_campaign_metrics_campaign_id_period" ON "campaign_metrics_snapshots" USING btree ("campaign_id","period_to");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_meta_connections_organisation_id" ON "meta_connections" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_meta_connections_organisation_id" ON "meta_connections" USING btree ("organisation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_post_analytics_post_id" ON "post_analytics" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "idx_post_analytics_organisation_id" ON "post_analytics" USING btree ("organisation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_published_campaigns_campaign_id" ON "published_campaigns" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "idx_published_campaigns_organisation_id" ON "published_campaigns" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_published_campaigns_creative_set_id" ON "published_campaigns" USING btree ("creative_set_id");--> statement-breakpoint
CREATE INDEX "idx_published_campaigns_status" ON "published_campaigns" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_published_posts_organisation_id" ON "published_posts" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_published_posts_campaign_id" ON "published_posts" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "idx_published_posts_platform_status" ON "published_posts" USING btree ("platform","status");