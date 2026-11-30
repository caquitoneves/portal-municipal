-- V8 (30/11/2026): um só desenho; identidade cadastrada pela Mencer (papel "implantacao").
ALTER TABLE portal.memberships DROP CONSTRAINT memberships_role_check;
--> statement-breakpoint
ALTER TABLE portal.memberships ADD CONSTRAINT memberships_role_check
  CHECK (role IN ('admin', 'editor', 'publicador', 'implantacao'));
--> statement-breakpoint
CREATE FUNCTION portal.aparencia_v8(antiga jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog
AS $$
  SELECT (antiga - 'tema' - 'cantos' - 'textura')
    || jsonb_build_object(
      'corDestaque', coalesce(antiga ->> 'corDestaque', '#e4603f'),
      'campanhas', coalesce(antiga -> 'campanhas', '[]'::jsonb),
      'temas', coalesce((
        SELECT jsonb_agg(CASE WHEN tema ? 'publico' THEN tema ELSE tema || '{"publico":"cidadao"}'::jsonb END)
        FROM jsonb_array_elements(antiga -> 'temas') AS tema
      ), '[]'::jsonb)
    );
$$;
--> statement-breakpoint
-- A tabela força RLS até para o dono; a conversão roda com a política suspensa.
ALTER TABLE portal.org_appearance NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
UPDATE portal.org_appearance
SET draft = portal.aparencia_v8(draft),
    published = CASE WHEN published IS NULL THEN NULL ELSE portal.aparencia_v8(published) END;
--> statement-breakpoint
ALTER TABLE portal.org_appearance FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP FUNCTION portal.aparencia_v8(jsonb);
