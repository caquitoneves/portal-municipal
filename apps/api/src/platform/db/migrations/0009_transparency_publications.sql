CREATE TABLE portal.transparency_publications (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  management_unit text NOT NULL CHECK (management_unit ~ '^[0-9]{1,4}$'),
  period text NOT NULL CHECK (period ~ '^[0-9]{4}(0[1-9]|1[0-2])$'),
  object_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  published_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  PRIMARY KEY (org_id, management_unit, period, revision),
  UNIQUE (org_id, management_unit, period, source_hash)
);
--> statement-breakpoint
ALTER TABLE portal.transparency_publications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.transparency_publications FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.transparency_publications TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT ON portal.transparency_publications TO portal_app;
--> statement-breakpoint
ALTER TABLE portal.audit_events
  DROP CONSTRAINT audit_event_publication_fingerprint,
  ADD CONSTRAINT audit_event_publication_fingerprint CHECK (
    (action NOT IN ('site.publish', 'transparency.publish')
      AND published_version IS NULL AND published_hash IS NULL)
    OR (
      action IN ('site.publish', 'transparency.publish')
      AND published_version IS NOT NULL AND published_version > 0
      AND published_hash IS NOT NULL AND published_hash ~ '^[0-9a-f]{64}$'
    )
  ) NOT VALID;
