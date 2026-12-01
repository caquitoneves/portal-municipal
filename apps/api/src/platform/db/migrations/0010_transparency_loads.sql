-- Staging das cargas do D1 (spec D1, seção 3). A prévia guarda só a projeção
-- pública (CPF mascarado); os arquivos de origem não ficam no banco.
CREATE TABLE portal.transparency_loads (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  id uuid NOT NULL DEFAULT portal.uuid_v7(),
  load_hash text NOT NULL CHECK (load_hash ~ '^[0-9a-f]{64}$'),
  source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  scopes jsonb NOT NULL CHECK (jsonb_typeof(scopes) = 'array'),
  files jsonb NOT NULL CHECK (jsonb_typeof(files) = 'array'),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'array'),
  status text NOT NULL DEFAULT 'staged' CHECK (status IN ('staged', 'published')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  published_by uuid,
  published_at timestamptz,
  result jsonb,
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, load_hash),
  CHECK (
    (status = 'staged' AND published_by IS NULL AND published_at IS NULL AND result IS NULL)
    OR (
      status = 'published' AND published_by IS NOT NULL AND published_at IS NOT NULL
      AND result IS NOT NULL AND jsonb_typeof(result) = 'object'
    )
  )
);
--> statement-breakpoint
ALTER TABLE portal.transparency_loads ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.transparency_loads FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.transparency_loads TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
-- A aplicação só lê, cria e confirma a publicação; nunca apaga nem edita o lote.
GRANT SELECT, INSERT ON portal.transparency_loads TO portal_app;
--> statement-breakpoint
GRANT UPDATE (status, published_by, published_at, result) ON portal.transparency_loads TO portal_app;
--> statement-breakpoint
-- Um lote publicado não volta a staging nem é publicado de novo.
CREATE FUNCTION portal.transparency_load_once() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD.status <> 'staged' OR NEW.status <> 'published' THEN
    RAISE EXCEPTION 'transparency_load_once: lote já publicado' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER transparency_load_once
  BEFORE UPDATE ON portal.transparency_loads
  FOR EACH ROW EXECUTE FUNCTION portal.transparency_load_once();
