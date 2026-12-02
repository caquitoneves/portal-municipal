ALTER TABLE portal.memberships DROP CONSTRAINT memberships_role_check;
--> statement-breakpoint
ALTER TABLE portal.memberships ADD CONSTRAINT memberships_role_check
  CHECK (role IN ('admin', 'editor', 'publicador', 'implantacao', 'sic', 'ouvidor', 'diario_responsavel'));
--> statement-breakpoint
CREATE TABLE portal.gazette_releases (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  year integer NOT NULL,
  number integer NOT NULL CHECK (number > 0),
  snapshot jsonb NOT NULL,
  actor_id uuid NOT NULL,
  ip text NOT NULL,
  UNIQUE (org_id, id),
  UNIQUE (org_id, year, number)
);
--> statement-breakpoint
CREATE TABLE portal.gazette_editions (
  org_id uuid NOT NULL,
  id uuid PRIMARY KEY,
  hash text NOT NULL CHECK (hash ~ '^[0-9a-f]{64}$'),
  published_at timestamptz NOT NULL,
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, id) REFERENCES portal.gazette_releases(org_id, id)
);
--> statement-breakpoint
CREATE TABLE portal.gazette_acts (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  kind text NOT NULL CHECK (kind IN ('law', 'decree', 'ordinance', 'procurement', 'contract', 'personnel', 'errata')),
  department text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  correction_of uuid,
  release_id uuid,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'submitted', 'approved')),
  FOREIGN KEY (org_id, correction_of) REFERENCES portal.gazette_editions(org_id, id),
  FOREIGN KEY (org_id, release_id) REFERENCES portal.gazette_releases(org_id, id),
  CHECK ((kind = 'errata') = (correction_of IS NOT NULL)),
  CHECK (release_id IS NULL OR state = 'approved')
);
--> statement-breakpoint
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['gazette_acts', 'gazette_editions', 'gazette_releases']
  LOOP
    EXECUTE format('ALTER TABLE portal.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE portal.%I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('CREATE POLICY org_scope ON portal.%I TO portal_app USING (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid) WITH CHECK (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)', table_name);
    EXECUTE format('GRANT SELECT, INSERT ON portal.%I TO portal_app', table_name);
  END LOOP;
END;
$$;
--> statement-breakpoint
GRANT UPDATE (kind, department, title, body, correction_of, release_id, revision, state) ON portal.gazette_acts TO portal_app;
--> statement-breakpoint
CREATE FUNCTION portal.keep_gazette_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_TABLE_NAME <> 'gazette_acts' THEN
    RAISE EXCEPTION 'Edições e reservas do Diário são imutáveis';
  END IF;
  IF TG_OP = 'DELETE' OR OLD.release_id IS NOT NULL THEN
    RAISE EXCEPTION 'Matéria do Diário vinculada é imutável';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER keep_gazette_acts BEFORE UPDATE OR DELETE ON portal.gazette_acts
FOR EACH ROW EXECUTE FUNCTION portal.keep_gazette_immutable();
--> statement-breakpoint
CREATE TRIGGER keep_gazette_releases BEFORE UPDATE OR DELETE ON portal.gazette_releases
FOR EACH ROW EXECUTE FUNCTION portal.keep_gazette_immutable();
--> statement-breakpoint
CREATE TRIGGER keep_gazette_editions BEFORE UPDATE OR DELETE ON portal.gazette_editions
FOR EACH ROW EXECUTE FUNCTION portal.keep_gazette_immutable();
