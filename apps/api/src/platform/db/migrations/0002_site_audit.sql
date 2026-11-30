CREATE TABLE portal.site_entries (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  kind text NOT NULL CHECK (kind IN ('page','news','menu','org-unit','service')),
  slug text NOT NULL,
  parent_id uuid,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','review','published')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  draft jsonb NOT NULL CHECK ((draft ->> 'kind') IS NOT DISTINCT FROM kind),
  published jsonb CHECK (published IS NULL OR (published ->> 'kind') IS NOT DISTINCT FROM kind),
  published_at timestamptz,
  UNIQUE (org_id, id),
  UNIQUE (org_id, kind, slug),
  FOREIGN KEY (org_id, parent_id) REFERENCES portal.site_entries(org_id, id),
  CHECK ((published IS NULL) = (published_at IS NULL)),
  CHECK (state <> 'published' OR published IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE portal.site_entries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.site_entries FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.site_entries TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON portal.site_entries TO portal_app;
--> statement-breakpoint
CREATE TABLE portal.site_versions (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  entry_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  payload jsonb NOT NULL,
  published_at timestamptz NOT NULL,
  actor_id uuid NOT NULL REFERENCES portal.users(id),
  PRIMARY KEY (org_id, entry_id, version),
  FOREIGN KEY (org_id, entry_id) REFERENCES portal.site_entries(org_id, id)
);
--> statement-breakpoint
ALTER TABLE portal.site_versions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.site_versions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.site_versions TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT ON portal.site_versions TO portal_app;
--> statement-breakpoint
CREATE TABLE portal.site_assets (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  media_type text NOT NULL CHECK (media_type IN ('image/png','image/jpeg','image/webp')),
  size integer NOT NULL CHECK (size BETWEEN 1 AND 524288),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
--> statement-breakpoint
ALTER TABLE portal.site_assets ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.site_assets FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.site_assets TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT ON portal.site_assets TO portal_app;
--> statement-breakpoint
CREATE TABLE portal.audit_events (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  sequence integer NOT NULL CHECK (sequence > 0),
  object_id uuid NOT NULL,
  actor_id uuid NOT NULL REFERENCES portal.users(id),
  action text NOT NULL,
  occurred_at timestamptz NOT NULL,
  ip text NOT NULL,
  before_data jsonb,
  after_data jsonb,
  previous_hash text CHECK (previous_hash ~ '^[0-9a-f]{64}$'),
  hash text NOT NULL CHECK (hash ~ '^[0-9a-f]{64}$'),
  PRIMARY KEY (org_id, sequence)
);
--> statement-breakpoint
ALTER TABLE portal.audit_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.audit_events FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.audit_events TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT ON portal.audit_events TO portal_app;
--> statement-breakpoint
CREATE INDEX audit_events_object_idx ON portal.audit_events (org_id, object_id, sequence);
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION portal.uuid_v7() TO portal_app;
