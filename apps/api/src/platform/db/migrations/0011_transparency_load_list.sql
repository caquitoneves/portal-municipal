-- Quem enviou e quem publicou uma carga (D1): devolve só o e-mail de quem tem
-- vínculo com o órgão do contexto atual (app.org_id). Usuários de outros órgãos
-- não aparecem, e nenhum outro dado da conta sai daqui.
CREATE FUNCTION portal.org_member_emails(user_ids uuid[])
RETURNS TABLE (user_id uuid, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT u.id, u.email
  FROM portal.users AS u
  JOIN portal.memberships AS m ON m.user_id = u.id
  WHERE u.id = ANY (user_ids)
    AND m.org_id = NULLIF(pg_catalog.current_setting('app.org_id', true), '')::uuid;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION portal.org_member_emails(uuid[]) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION portal.org_member_emails(uuid[]) TO portal_app;
--> statement-breakpoint
-- Renovar a conferência de um lote em staging que foi superado (reenvio dos
-- mesmos arquivos): só a data e quem reenviou mudam; o conteúdo não.
GRANT UPDATE (created_at, created_by) ON portal.transparency_loads TO portal_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION portal.transparency_load_once() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD.status <> 'staged' OR NEW.status NOT IN ('staged', 'published') THEN
    RAISE EXCEPTION 'transparency_load_once: lote já publicado' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
