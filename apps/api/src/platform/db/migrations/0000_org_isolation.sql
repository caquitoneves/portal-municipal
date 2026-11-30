CREATE FUNCTION portal.uuid_v7() RETURNS uuid
LANGUAGE sql VOLATILE SET search_path = pg_catalog
AS $$
  SELECT encode(
    set_byte(bytes, 6, (get_byte(bytes, 6) & 15) | 112),
    'hex'
  )::uuid
  FROM (
    SELECT overlay(uuid_send(gen_random_uuid()) placing
      substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3)
      FROM 1 FOR 6
    ) AS bytes
  ) AS source;
$$;
--> statement-breakpoint
CREATE TABLE portal.orgs (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL
);
--> statement-breakpoint
CREATE TABLE portal.org_domains (
  host text PRIMARY KEY CHECK (host = lower(host) AND host !~ '[:/[:space:]]' AND host <> '' AND right(host, 1) <> '.'),
  org_id uuid NOT NULL REFERENCES portal.orgs(id)
);
--> statement-breakpoint
CREATE TABLE portal.org_modules (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  module text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  PRIMARY KEY (org_id, module)
);
--> statement-breakpoint
ALTER TABLE portal.org_modules ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.org_modules FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.org_modules TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON portal.org_modules TO portal_app;
--> statement-breakpoint
CREATE FUNCTION portal.resolve_org_by_host(hostname text)
RETURNS TABLE (org_id uuid, slug text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT o.id, o.slug
  FROM portal.org_domains AS d
  JOIN portal.orgs AS o ON o.id = d.org_id
  WHERE d.host = lower(rtrim(hostname, '.'));
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION portal.uuid_v7() FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION portal.resolve_org_by_host(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION portal.resolve_org_by_host(text) TO portal_app;
