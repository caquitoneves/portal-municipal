CREATE FUNCTION portal.public_org_profile(hostname text)
RETURNS TABLE (org_id uuid, slug text, name text, primary_color text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT o.id, o.slug, o.name, o.theme ->> 'primary'
  FROM portal.resolve_org_by_host(hostname) resolved
  JOIN portal.orgs o ON o.id = resolved.org_id;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION portal.public_org_profile(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION portal.public_org_profile(text) TO portal_app;
