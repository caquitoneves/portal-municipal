CREATE TABLE portal.radar_evidence (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  cycle integer NOT NULL,
  item text NOT NULL,
  link text,
  file_name text,
  file_base64 text,
  confirmed_at timestamptz,
  confirmed_by uuid,
  PRIMARY KEY (org_id, cycle, item),
  CHECK ((link IS NOT NULL AND file_base64 IS NULL AND file_name IS NULL)
    OR (link IS NULL AND file_base64 IS NOT NULL AND file_name IS NOT NULL)),
  CHECK ((confirmed_at IS NULL) = (confirmed_by IS NULL))
);
--> statement-breakpoint
CREATE TABLE portal.radar_reports (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  month text NOT NULL CHECK (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  report jsonb NOT NULL,
  PRIMARY KEY (org_id, month)
);
--> statement-breakpoint
CREATE TABLE portal.radar_expiries (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  id uuid NOT NULL DEFAULT portal.uuid_v7(),
  title text NOT NULL,
  due date NOT NULL,
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, title, due)
);
--> statement-breakpoint
CREATE TABLE portal.radar_alerts (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  key text NOT NULL,
  PRIMARY KEY (org_id, key)
);
--> statement-breakpoint
DO $$
DECLARE name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['radar_evidence', 'radar_reports', 'radar_expiries', 'radar_alerts']
  LOOP
    EXECUTE format('ALTER TABLE portal.%I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format('ALTER TABLE portal.%I FORCE ROW LEVEL SECURITY', name);
    EXECUTE format(
      'CREATE POLICY org_scope ON portal.%I TO portal_app USING (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid) WITH CHECK (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)',
      name
    );
    EXECUTE format('GRANT SELECT, INSERT ON portal.%I TO portal_app', name);
  END LOOP;
END;
$$;
--> statement-breakpoint
GRANT UPDATE (link, file_name, file_base64, confirmed_at, confirmed_by) ON portal.radar_evidence TO portal_app;
--> statement-breakpoint
GRANT UPDATE (report) ON portal.radar_reports TO portal_app;
