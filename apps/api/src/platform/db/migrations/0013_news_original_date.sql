ALTER TABLE portal.site_entries ADD COLUMN original_published_at timestamptz;
--> statement-breakpoint
ALTER TABLE portal.site_entries ADD CONSTRAINT site_entries_original_date_news
  CHECK (original_published_at IS NULL OR kind = 'news');
