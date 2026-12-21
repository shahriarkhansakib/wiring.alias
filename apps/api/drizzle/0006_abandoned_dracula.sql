CREATE TABLE "creative_board_assets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"image_src" text NOT NULL,
	"tag" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_creative_board_assets_kind" CHECK ("creative_board_assets"."kind" IN ('product', 'background')),
	CONSTRAINT "chk_creative_board_assets_tag" CHECK ("creative_board_assets"."tag" IN ('taken_from_brief', 'added_by_us', 'created_by_agents')),
	CONSTRAINT "chk_creative_board_assets_pos_non_negative" CHECK ("creative_board_assets"."position" >= 0),
	CONSTRAINT "chk_creative_board_assets_image_src" CHECK ("creative_board_assets"."image_src" LIKE '/demo/%' OR "creative_board_assets"."image_src" LIKE 'https://%')
);
--> statement-breakpoint
CREATE TABLE "creative_board_folder_assets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"folder_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"image_src" text NOT NULL,
	"tag" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_creative_board_folder_assets_kind" CHECK ("creative_board_folder_assets"."kind" IN ('product', 'background')),
	CONSTRAINT "chk_creative_board_folder_assets_tag" CHECK ("creative_board_folder_assets"."tag" IN ('taken_from_brief', 'added_by_us', 'created_by_agents')),
	CONSTRAINT "chk_creative_board_folder_assets_pos_non_negative" CHECK ("creative_board_folder_assets"."position" >= 0),
	CONSTRAINT "chk_creative_board_folder_assets_image_src" CHECK ("creative_board_folder_assets"."image_src" LIKE '/demo/%' OR "creative_board_folder_assets"."image_src" LIKE 'https://%')
);
--> statement-breakpoint
CREATE TABLE "creative_board_folder_text_files" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"folder_id" uuid NOT NULL,
	"name" text NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_creative_board_folder_text_files_pos_non_negative" CHECK ("creative_board_folder_text_files"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "creative_board_folders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_creative_board_folders_pos_non_negative" CHECK ("creative_board_folders"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "creative_board_ideas" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"name" text NOT NULL,
	"product_asset_id" uuid NOT NULL,
	"background_asset_id" uuid NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"position" integer NOT NULL,
	"is_selected_final" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_creative_board_ideas_pos_non_negative" CHECK ("creative_board_ideas"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "creative_set_approvals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"creative_set_id" uuid NOT NULL,
	"side" text NOT NULL,
	"decision" text NOT NULL,
	"decided_by_id" uuid NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_creative_set_approvals_side" CHECK ("creative_set_approvals"."side" IN ('staff', 'client')),
	CONSTRAINT "chk_creative_set_approvals_decision" CHECK ("creative_set_approvals"."decision" IN ('internal_approved', 'approved', 'changes_requested')),
	CONSTRAINT "chk_creative_set_approvals_comment_required" CHECK ("creative_set_approvals"."decision" <> 'changes_requested' OR ("creative_set_approvals"."comment" IS NOT NULL AND length(btrim("creative_set_approvals"."comment")) > 0))
);
--> statement-breakpoint
CREATE TABLE "creative_sets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_creative_sets_version_positive" CHECK ("creative_sets"."version" > 0),
	CONSTRAINT "chk_creative_sets_status" CHECK ("creative_sets"."status" IN ('staff_review', 'client_review', 'changes_requested', 'approved'))
);
--> statement-breakpoint
CREATE TABLE "creatives" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"creative_set_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"placement" text NOT NULL,
	"image_src" text NOT NULL,
	"image_alt" text NOT NULL,
	"primary_text" text NOT NULL,
	"headline" text NOT NULL,
	"call_to_action" text NOT NULL,
	"text_align" text DEFAULT 'left' NOT NULL,
	"scrim" boolean DEFAULT false NOT NULL,
	"variant_index" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_creatives_position_non_negative" CHECK ("creatives"."position" >= 0),
	CONSTRAINT "chk_creatives_variant_index_non_negative" CHECK ("creatives"."variant_index" >= 0),
	CONSTRAINT "chk_creatives_placement" CHECK ("creatives"."placement" IN ('feed', 'story')),
	CONSTRAINT "chk_creatives_cta" CHECK ("creatives"."call_to_action" IN ('send_message', 'order_now', 'learn_more')),
	CONSTRAINT "chk_creatives_text_align" CHECK ("creatives"."text_align" IN ('left', 'center', 'right')),
	CONSTRAINT "chk_creatives_image_src" CHECK ("creatives"."image_src" LIKE '/demo/%' OR "creatives"."image_src" LIKE 'https://%')
);
--> statement-breakpoint
ALTER TABLE "creative_board_assets" ADD CONSTRAINT "creative_board_assets_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_board_folder_assets" ADD CONSTRAINT "creative_board_folder_assets_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_board_folder_assets" ADD CONSTRAINT "creative_board_folder_assets_folder_id_creative_board_folders_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."creative_board_folders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_board_folder_text_files" ADD CONSTRAINT "creative_board_folder_text_files_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_board_folder_text_files" ADD CONSTRAINT "creative_board_folder_text_files_folder_id_creative_board_folders_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."creative_board_folders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_board_folders" ADD CONSTRAINT "creative_board_folders_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_board_ideas" ADD CONSTRAINT "creative_board_ideas_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_board_ideas" ADD CONSTRAINT "creative_board_ideas_product_asset_id_creative_board_assets_id_fk" FOREIGN KEY ("product_asset_id") REFERENCES "public"."creative_board_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_board_ideas" ADD CONSTRAINT "creative_board_ideas_background_asset_id_creative_board_assets_id_fk" FOREIGN KEY ("background_asset_id") REFERENCES "public"."creative_board_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_set_approvals" ADD CONSTRAINT "creative_set_approvals_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_set_approvals" ADD CONSTRAINT "creative_set_approvals_creative_set_id_creative_sets_id_fk" FOREIGN KEY ("creative_set_id") REFERENCES "public"."creative_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_set_approvals" ADD CONSTRAINT "creative_set_approvals_decided_by_id_user_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_sets" ADD CONSTRAINT "creative_sets_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_sets" ADD CONSTRAINT "creative_sets_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creatives" ADD CONSTRAINT "creatives_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creatives" ADD CONSTRAINT "creatives_creative_set_id_creative_sets_id_fk" FOREIGN KEY ("creative_set_id") REFERENCES "public"."creative_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_creative_board_assets_org_kind_pos" ON "creative_board_assets" USING btree ("organisation_id","kind","position");--> statement-breakpoint
CREATE INDEX "idx_creative_board_folder_assets_org_folder_kind_pos" ON "creative_board_folder_assets" USING btree ("organisation_id","folder_id","kind","position");--> statement-breakpoint
CREATE INDEX "idx_creative_board_folder_text_files_org_folder_pos" ON "creative_board_folder_text_files" USING btree ("organisation_id","folder_id","position");--> statement-breakpoint
CREATE INDEX "idx_creative_board_folders_org_pos" ON "creative_board_folders" USING btree ("organisation_id","position");--> statement-breakpoint
CREATE INDEX "idx_creative_board_ideas_org_pos" ON "creative_board_ideas" USING btree ("organisation_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_creative_board_ideas_selected_final" ON "creative_board_ideas" USING btree ("organisation_id") WHERE "creative_board_ideas"."is_selected_final" = true;--> statement-breakpoint
CREATE INDEX "idx_creative_set_approvals_organisation_id" ON "creative_set_approvals" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_creative_set_approvals_set_id" ON "creative_set_approvals" USING btree ("creative_set_id");--> statement-breakpoint
CREATE INDEX "idx_creative_set_approvals_decided_by_id" ON "creative_set_approvals" USING btree ("decided_by_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_creative_sets_campaign_version" ON "creative_sets" USING btree ("campaign_id","version");--> statement-breakpoint
CREATE INDEX "idx_creative_sets_organisation_id" ON "creative_sets" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_creative_sets_campaign_id" ON "creative_sets" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_creatives_set_position" ON "creatives" USING btree ("creative_set_id","position");--> statement-breakpoint
CREATE INDEX "idx_creatives_organisation_id" ON "creatives" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "idx_creatives_creative_set_id" ON "creatives" USING btree ("creative_set_id");