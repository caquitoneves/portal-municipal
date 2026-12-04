-- Mutations to team membership and invitations share one lock per organization.
CREATE FUNCTION portal.lock_team_admin(session_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  org uuid := NULLIF(current_setting('app.org_id', true), '')::uuid;
  actor uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(org::text, 221));
  SELECT s.user_id INTO actor
  FROM portal.read_session_membership(session_hash) AS s
  WHERE s.selected_org_id = org AND s.roles && ARRAY['admin','admin_org'];
  IF actor IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'PT403', MESSAGE = 'A equipe é gerenciada pela Administração do órgão.';
  END IF;
  RETURN actor;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.list_team_invites(session_hash text)
RETURNS TABLE (id uuid, email text, roles text[], expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT i.id, i.email, i.roles, i.expires_at
  FROM portal.read_session_membership(session_hash) AS s
  JOIN portal.membership_invite AS i ON i.org_id = s.selected_org_id
  WHERE s.selected_org_id = NULLIF(current_setting('app.org_id', true), '')::uuid
    AND s.roles && ARRAY['admin','admin_org']
    AND i.accepted_at IS NULL AND i.revoked_at IS NULL
  ORDER BY i.created_at DESC, i.id;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.issue_team_invite(
  session_hash text, invite_email text, invite_roles text[], new_hash text, replaces uuid
) RETURNS TABLE (id uuid, email text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  actor uuid := portal.lock_team_admin(session_hash);
  org uuid := current_setting('app.org_id')::uuid;
  old_invite portal.membership_invite%ROWTYPE;
  issued timestamptz := clock_timestamp();
BEGIN
  IF replaces IS NOT NULL THEN
    SELECT i.* INTO old_invite FROM portal.membership_invite AS i
    WHERE i.id = replaces AND i.org_id = org AND i.accepted_at IS NULL AND i.revoked_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE = 'PT404', MESSAGE = 'Convite pendente não encontrado.';
    END IF;
    invite_email := old_invite.email;
    invite_roles := old_invite.roles;
  END IF;
  IF EXISTS (
    SELECT 1 FROM portal.memberships AS m JOIN portal.users AS u ON u.id = m.user_id
    WHERE m.org_id = org AND u.email = invite_email
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Esta pessoa já faz parte da equipe.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM portal.membership_invite AS i
    WHERE i.org_id = org AND i.email = invite_email AND i.accepted_at IS NULL AND i.revoked_at IS NULL
      AND i.expires_at > issued AND i.id IS DISTINCT FROM replaces
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Já existe um convite válido. Use Reenviar convite.';
  END IF;
  UPDATE portal.membership_invite AS i SET revoked_at = issued, revoked_by_user_id = actor
  WHERE i.org_id = org AND i.email = invite_email AND i.accepted_at IS NULL AND i.revoked_at IS NULL;
  RETURN QUERY
    INSERT INTO portal.membership_invite AS i
      (org_id, email, roles, token_hash, invited_by_user_id, created_at, expires_at)
    VALUES (org, invite_email, invite_roles, new_hash, actor, issued, issued + interval '7 days')
    RETURNING i.id, i.email;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.revoke_team_invite(session_hash text, invite_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE actor uuid := portal.lock_team_admin(session_hash);
BEGIN
  UPDATE portal.membership_invite AS i SET revoked_at = clock_timestamp(), revoked_by_user_id = actor
  WHERE i.org_id = current_setting('app.org_id')::uuid AND i.id = invite_id
    AND i.accepted_at IS NULL AND i.revoked_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT404', MESSAGE = 'Convite pendente não encontrado.';
  END IF;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.change_team_member(session_hash text, member_id uuid, new_roles text[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  actor uuid := portal.lock_team_admin(session_hash);
  org uuid := current_setting('app.org_id')::uuid;
  old_roles text[];
  member_enabled boolean;
  admin_roles constant text[] := ARRAY['admin','admin_org'];
BEGIN
  SELECT COALESCE(m.roles, ARRAY[m.role]), u.active INTO old_roles, member_enabled
  FROM portal.memberships AS m JOIN portal.users AS u ON u.id = m.user_id
  WHERE m.org_id = org AND m.user_id = member_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT404', MESSAGE = 'Pessoa não encontrada nesta equipe.';
  END IF;
  IF 'implantacao' = ANY(old_roles) THEN
    RAISE EXCEPTION USING ERRCODE = 'PT403', MESSAGE = 'A conta de implantação é gerenciada pela Mencer.';
  END IF;
  IF new_roles IS NOT NULL AND (
    cardinality(new_roles) < 1 OR array_ndims(new_roles) <> 1 OR array_position(new_roles, NULL) IS NOT NULL
    OR NOT (new_roles <@ ARRAY['admin_org','editor','publicador','sic','ouvidor',
       'diario_responsavel','protocolo','transparencia','controle_interno'])
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'Informe os papéis institucionais da pessoa.';
  END IF;
  IF member_enabled AND old_roles && admin_roles AND NOT COALESCE(new_roles && admin_roles, false)
    AND NOT EXISTS (
      SELECT 1 FROM portal.memberships AS m JOIN portal.users AS u ON u.id = m.user_id
      WHERE m.org_id = org AND m.user_id <> member_id AND u.active
        AND COALESCE(m.roles, ARRAY[m.role]) && admin_roles
    )
  THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'O órgão precisa manter pelo menos uma Administração ativa.';
  END IF;
  IF new_roles IS NULL THEN
    DELETE FROM portal.memberships AS m WHERE m.org_id = org AND m.user_id = member_id;
  ELSE
    UPDATE portal.memberships AS m SET role = new_roles[1], roles = new_roles
    WHERE m.org_id = org AND m.user_id = member_id;
  END IF;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.inspect_team_invite(invite_hash text, session_hash text)
RETURNS TABLE (email text, org_name text, existing_account boolean, signed_in boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT i.email, o.name, u.id IS NOT NULL, COALESCE(s.user_id = u.id, false)
  FROM portal.membership_invite AS i JOIN portal.orgs AS o ON o.id = i.org_id
  LEFT JOIN portal.users AS u ON u.email = i.email
  LEFT JOIN portal.read_session(session_hash) AS s ON true
  WHERE i.org_id = NULLIF(current_setting('app.org_id', true), '')::uuid
    AND i.token_hash = invite_hash AND i.accepted_at IS NULL AND i.revoked_at IS NULL
    AND i.expires_at > statement_timestamp() AND COALESCE(u.active, true)
    AND NOT EXISTS (
      SELECT 1 FROM portal.memberships AS m WHERE m.user_id = u.id AND m.org_id = i.org_id
    );
$$;
--> statement-breakpoint
CREATE FUNCTION portal.accept_team_invite(invite_hash text, session_hash text, new_password_hash text)
RETURNS TABLE (invite_id uuid, accepted_user uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  org uuid := NULLIF(current_setting('app.org_id', true), '')::uuid;
  invite portal.membership_invite%ROWTYPE;
  person portal.users%ROWTYPE;
  person_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(org::text, 221));
  SELECT i.* INTO invite FROM portal.membership_invite AS i
  WHERE i.org_id = org AND i.token_hash = invite_hash AND i.accepted_at IS NULL
    AND i.revoked_at IS NULL AND i.expires_at > clock_timestamp()
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT404', MESSAGE = 'Este convite está indisponível. Solicite um novo à Administração.';
  END IF;
  SELECT u.* INTO person FROM portal.users AS u WHERE u.email = invite.email;
  IF FOUND THEN
    IF NOT person.active OR NOT EXISTS (
      SELECT 1 FROM portal.read_session(session_hash) AS s WHERE s.user_id = person.id
    ) THEN
      RAISE EXCEPTION USING ERRCODE = 'PT403', MESSAGE = 'Entre com a conta do e-mail convidado.';
    END IF;
    person_id := person.id;
  ELSE
    IF new_password_hash IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'PT400', MESSAGE = 'Crie uma senha para aceitar o convite.';
    END IF;
    INSERT INTO portal.users AS u (email, password_hash) VALUES (invite.email, new_password_hash)
    ON CONFLICT (email) DO NOTHING RETURNING u.id INTO person_id;
    IF person_id IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'PT403', MESSAGE = 'Entre com a conta do e-mail convidado.';
    END IF;
  END IF;
  INSERT INTO portal.memberships (user_id, org_id, role, roles)
  VALUES (person_id, org, invite.roles[1], invite.roles)
  ON CONFLICT (user_id, org_id) DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Esta pessoa já faz parte da equipe.';
  END IF;
  UPDATE portal.membership_invite AS i SET accepted_at = clock_timestamp(), accepted_by_user_id = person_id
  WHERE i.id = invite.id;
  RETURN QUERY SELECT invite.id, person_id;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION portal.lock_team_admin(text), portal.list_team_invites(text),
  portal.issue_team_invite(text, text, text[], text, uuid), portal.revoke_team_invite(text, uuid),
  portal.change_team_member(text, uuid, text[]), portal.inspect_team_invite(text, text),
  portal.accept_team_invite(text, text, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION portal.list_team_invites(text),
  portal.issue_team_invite(text, text, text[], text, uuid), portal.revoke_team_invite(text, uuid),
  portal.change_team_member(text, uuid, text[]), portal.inspect_team_invite(text, text),
  portal.accept_team_invite(text, text, text) TO portal_app;
