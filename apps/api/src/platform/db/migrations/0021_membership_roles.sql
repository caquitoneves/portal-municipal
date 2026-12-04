ALTER TABLE portal.memberships
  ADD COLUMN roles text[],
  DROP CONSTRAINT memberships_role_check;
--> statement-breakpoint
ALTER TABLE portal.memberships
  ADD CONSTRAINT memberships_role_check CHECK (role IN (
    'admin', 'admin_org', 'editor', 'publicador', 'implantacao', 'sic',
    'ouvidor', 'diario_responsavel', 'protocolo', 'transparencia', 'controle_interno'
  )),
  ADD CONSTRAINT memberships_roles_check CHECK (
    roles IS NULL OR (
      pg_catalog.cardinality(roles) > 0
      AND pg_catalog.array_ndims(roles) = 1
      AND pg_catalog.array_position(roles, NULL::text) IS NULL
      AND role = ANY(roles)
      AND roles <@ ARRAY[
        'admin', 'admin_org', 'editor', 'publicador', 'implantacao', 'sic',
        'ouvidor', 'diario_responsavel', 'protocolo', 'transparencia', 'controle_interno'
      ]::text[]
    )
  );
--> statement-breakpoint
-- Keep the scalar contract for existing SQL integrations. New queries read the complete membership.
CREATE FUNCTION portal.read_session_membership(session_hash text)
RETURNS TABLE (user_id uuid, selected_org_id uuid, role text, roles text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT s.user_id, s.selected_org_id, s.role,
    CASE WHEN s.selected_org_id IS NULL THEN ARRAY[]::text[] ELSE COALESCE(m.roles, ARRAY[s.role]) END
  FROM portal.read_session(session_hash) AS s
  LEFT JOIN portal.memberships AS m ON m.user_id = s.user_id AND m.org_id = s.selected_org_id;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.list_session_memberships(session_hash text)
RETURNS TABLE (org_id uuid, slug text, name text, role text, roles text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT o.org_id, o.slug, o.name, o.role, COALESCE(m.roles, ARRAY[o.role])
  FROM portal.list_session_orgs(session_hash) AS o
  JOIN portal.read_session(session_hash) AS s ON true
  JOIN portal.memberships AS m ON m.user_id = s.user_id AND m.org_id = o.org_id
  ORDER BY o.name, o.org_id;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION portal.read_session_membership(text), portal.list_session_memberships(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION portal.read_session_membership(text), portal.list_session_memberships(text) TO portal_app;
--> statement-breakpoint
CREATE TABLE portal.membership_invite (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  email text NOT NULL CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 1 AND 254),
  roles text[] NOT NULL CHECK (
    cardinality(roles) > 0
    AND array_ndims(roles) = 1
    AND array_position(roles, NULL::text) IS NULL
    AND roles <@ ARRAY[
      'admin_org', 'editor', 'publicador', 'sic', 'ouvidor',
      'diario_responsavel', 'protocolo', 'transparencia', 'controle_interno'
    ]::text[]
  ),
  invited_by_user_id uuid NOT NULL REFERENCES portal.users(id),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  expires_at timestamptz NOT NULL CHECK (
    expires_at > created_at AND expires_at <= created_at + interval '7 days'
  ),
  accepted_at timestamptz,
  accepted_by_user_id uuid REFERENCES portal.users(id),
  revoked_at timestamptz,
  revoked_by_user_id uuid REFERENCES portal.users(id),
  CHECK ((accepted_at IS NULL) = (accepted_by_user_id IS NULL)),
  CHECK ((revoked_at IS NULL) = (revoked_by_user_id IS NULL)),
  CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX membership_invite_pending_uq
  ON portal.membership_invite (org_id, email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
--> statement-breakpoint
ALTER TABLE portal.membership_invite ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.membership_invite FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.membership_invite TO portal_app, portal_owner
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
REVOKE ALL ON TABLE portal.membership_invite FROM PUBLIC, portal_app;

--> statement-breakpoint
CREATE FUNCTION portal.list_org_team(session_hash text)
RETURNS TABLE (user_id uuid, email text, display_name text, active boolean, roles text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT u.id, u.email, u.display_name, u.active, COALESCE(m.roles, ARRAY[m.role])
  FROM portal.read_session_membership(session_hash) AS s
  JOIN portal.memberships AS m ON m.org_id = s.selected_org_id
  JOIN portal.users AS u ON u.id = m.user_id
  WHERE s.selected_org_id = NULLIF(current_setting('app.org_id', true), '')::uuid
    AND s.roles && ARRAY['admin_org', 'admin']::text[]
  ORDER BY u.email, u.id;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION portal.list_org_team(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION portal.list_org_team(text) TO portal_app;
