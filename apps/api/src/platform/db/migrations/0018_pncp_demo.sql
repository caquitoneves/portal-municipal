ALTER TABLE portal.gazette_acts ADD UNIQUE (org_id, id);
--> statement-breakpoint
CREATE TABLE portal.pncp_processes (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  source_id uuid,
  FOREIGN KEY (org_id, source_id) REFERENCES portal.gazette_acts(org_id, id),
  form jsonb NOT NULL CHECK (jsonb_typeof(form) = 'object'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','validated','queued','simulated','sent','error')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  package jsonb,
  issues jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(issues) = 'array'),
  receipt jsonb,
  published_at timestamptz,
  CHECK ((status IN ('simulated','sent')) = (published_at IS NOT NULL AND receipt IS NOT NULL)),
  CHECK (status NOT IN ('validated','queued','simulated','sent') OR package IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE portal.pncp_processes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.pncp_processes FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.pncp_processes TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT ON portal.pncp_processes TO portal_app;
--> statement-breakpoint
GRANT UPDATE (source_id, form, status, revision, package, issues, receipt, published_at) ON portal.pncp_processes TO portal_app;
--> statement-breakpoint
CREATE FUNCTION portal.keep_pncp_publication_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD.status IN ('simulated','sent') THEN
    RAISE EXCEPTION 'Pacote PNCP publicado é imutável';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER keep_pncp_publication_immutable BEFORE UPDATE ON portal.pncp_processes
FOR EACH ROW EXECUTE FUNCTION portal.keep_pncp_publication_immutable();
--> statement-breakpoint
ALTER TABLE portal.audit_events
  DROP CONSTRAINT audit_event_publication_fingerprint,
  ADD CONSTRAINT audit_event_publication_fingerprint CHECK (
    (action NOT IN ('site.publish','transparency.publish','gazette.publish','gazette.errata.publish','pncp.simulate')
      AND published_version IS NULL AND published_hash IS NULL)
    OR (action IN ('site.publish','transparency.publish','gazette.publish','gazette.errata.publish','pncp.simulate')
      AND published_version IS NOT NULL AND published_version > 0
      AND published_hash IS NOT NULL AND published_hash ~ '^[0-9a-f]{64}$')
  ) NOT VALID;
