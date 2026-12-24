CREATE TABLE "creative_media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"uploaded_by_user_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creative_media_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "chk_creative_media_content_type" CHECK ("creative_media"."content_type" IN ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "chk_creative_media_size_bytes" CHECK ("creative_media"."size_bytes" > 0 AND "creative_media"."size_bytes" <= 4194304)
);
--> statement-breakpoint
ALTER TABLE "creative_board_assets" DROP CONSTRAINT "chk_creative_board_assets_image_src";--> statement-breakpoint
ALTER TABLE "creative_board_folder_assets" DROP CONSTRAINT "chk_creative_board_folder_assets_image_src";--> statement-breakpoint
ALTER TABLE "creatives" DROP CONSTRAINT "chk_creatives_image_src";--> statement-breakpoint
ALTER TABLE "creative_media" ADD CONSTRAINT "creative_media_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_media" ADD CONSTRAINT "creative_media_uploaded_by_user_id_user_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_creative_media_org_created" ON "creative_media" USING btree ("organisation_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_creative_media_uploaded_by" ON "creative_media" USING btree ("uploaded_by_user_id");--> statement-breakpoint
ALTER TABLE "creative_board_assets" ADD CONSTRAINT "chk_creative_board_assets_image_src" CHECK ("creative_board_assets"."image_src" LIKE '/demo/%' OR "creative_board_assets"."image_src" LIKE 'https://%' OR "creative_board_assets"."image_src" LIKE '/api/v1/organisations/%/media/%');--> statement-breakpoint
ALTER TABLE "creative_board_folder_assets" ADD CONSTRAINT "chk_creative_board_folder_assets_image_src" CHECK ("creative_board_folder_assets"."image_src" LIKE '/demo/%' OR "creative_board_folder_assets"."image_src" LIKE 'https://%' OR "creative_board_folder_assets"."image_src" LIKE '/api/v1/organisations/%/media/%');--> statement-breakpoint
ALTER TABLE "creatives" ADD CONSTRAINT "chk_creatives_image_src" CHECK ("creatives"."image_src" LIKE '/demo/%' OR "creatives"."image_src" LIKE 'https://%' OR "creatives"."image_src" LIKE '/api/v1/organisations/%/media/%');