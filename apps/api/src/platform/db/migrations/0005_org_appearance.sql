CREATE TABLE portal.org_appearance (
  org_id uuid PRIMARY KEY REFERENCES portal.orgs(id),
  draft jsonb NOT NULL,
  published jsonb,
  revision integer NOT NULL CHECK (revision > 0),
  published_at timestamptz,
  CHECK ((published IS NULL) = (published_at IS NULL))
);
--> statement-breakpoint
ALTER TABLE portal.org_appearance ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.org_appearance FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.org_appearance TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON portal.org_appearance TO portal_app;
--> statement-breakpoint
ALTER TABLE portal.site_assets DROP CONSTRAINT IF EXISTS site_assets_media_type_check;
--> statement-breakpoint
ALTER TABLE portal.site_assets ADD CONSTRAINT site_assets_media_type_check
  CHECK (media_type IN ('image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'));
