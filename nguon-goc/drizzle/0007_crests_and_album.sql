ALTER TABLE cam_matches ADD COLUMN home_logo TEXT;
--> statement-breakpoint
ALTER TABLE cam_matches ADD COLUMN away_logo TEXT;
--> statement-breakpoint
ALTER TABLE cam_items ADD COLUMN collection_days INTEGER NOT NULL DEFAULT 0 CHECK(collection_days >= 0);
