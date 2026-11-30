ALTER TABLE portal.orgs ADD COLUMN theme jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(theme) = 'object');
--> statement-breakpoint
CREATE TABLE portal.users (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email))),
  password_hash text NOT NULL CHECK (left(password_hash, 10) = '$argon2id$'),
  active boolean NOT NULL DEFAULT true
);
--> statement-breakpoint
CREATE TABLE portal.memberships (
  user_id uuid NOT NULL REFERENCES portal.users(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES portal.orgs(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'editor', 'publicador')),
  PRIMARY KEY (user_id, org_id)
);
--> statement-breakpoint
CREATE TABLE portal.sessions (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid NOT NULL REFERENCES portal.users(id) ON DELETE CASCADE,
  org_id uuid REFERENCES portal.orgs(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX sessions_expires_idx ON portal.sessions(expires_at);
--> statement-breakpoint
CREATE TABLE portal.login_attempts (
  bucket text PRIMARY KEY CHECK (bucket ~ '^(ip|account):[0-9a-f]{64}$'),
  window_started timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts > 0)
);
--> statement-breakpoint
CREATE INDEX login_attempts_window_idx ON portal.login_attempts(window_started);
--> statement-breakpoint
CREATE FUNCTION portal.check_login_rate(ip_hash text, account_hash text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  window_start timestamptz := date_bin(interval '15 minutes', statement_timestamp(), '2020-01-01 UTC'::timestamptz);
  bucket_key text;
  allowed_attempts integer;
  taken integer;
BEGIN
  DELETE FROM portal.login_attempts WHERE window_started < window_start;
  FOR bucket_key, allowed_attempts IN
    SELECT 'ip:' || ip_hash, 30 UNION ALL SELECT 'account:' || account_hash, 5
  LOOP
    INSERT INTO portal.login_attempts AS l (bucket, window_started, attempts)
    VALUES (bucket_key, window_start, 1)
    ON CONFLICT (bucket) DO UPDATE SET
      window_started = EXCLUDED.window_started,
      attempts = CASE WHEN l.window_started = EXCLUDED.window_started THEN l.attempts + 1 ELSE 1 END
    WHERE l.window_started < EXCLUDED.window_started
      OR (l.window_started = EXCLUDED.window_started AND l.attempts < allowed_attempts)
    RETURNING attempts INTO taken;
    IF NOT FOUND THEN RETURN false; END IF;
  END LOOP;
  RETURN true;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.find_login(login_email text)
RETURNS TABLE (user_id uuid, password_hash text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT u.id, u.password_hash FROM portal.users AS u WHERE u.email = login_email AND u.active;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.create_session(login_user uuid, session_hash text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
BEGIN
  DELETE FROM portal.sessions WHERE expires_at <= statement_timestamp();
  INSERT INTO portal.sessions (token_hash, user_id, expires_at)
  SELECT session_hash, u.id, statement_timestamp() + interval '8 hours'
  FROM portal.users AS u WHERE u.id = login_user AND u.active;
  RETURN FOUND;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.read_session(session_hash text)
RETURNS TABLE (user_id uuid, selected_org_id uuid, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT s.user_id, m.org_id, m.role
  FROM portal.sessions AS s
  JOIN portal.users AS u ON u.id = s.user_id AND u.active
  LEFT JOIN portal.memberships AS m ON m.user_id = s.user_id AND m.org_id = s.org_id
  WHERE s.token_hash = session_hash AND s.expires_at > statement_timestamp();
$$;
--> statement-breakpoint
CREATE FUNCTION portal.list_session_orgs(session_hash text)
RETURNS TABLE (org_id uuid, slug text, name text, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT m.org_id, o.slug, o.name, m.role
  FROM portal.read_session(session_hash) AS s
  JOIN portal.memberships AS m ON m.user_id = s.user_id
  JOIN portal.orgs AS o ON o.id = m.org_id
  ORDER BY o.name, o.id;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.select_session_org(session_hash text, selected_org uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
BEGIN
  UPDATE portal.sessions AS s SET org_id = selected_org
  FROM portal.read_session(session_hash) AS current_session
  JOIN portal.memberships AS m ON m.user_id = current_session.user_id AND m.org_id = selected_org
  WHERE s.token_hash = session_hash;
  RETURN FOUND;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.revoke_session(session_hash text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
AS $$
  DELETE FROM portal.sessions WHERE token_hash = session_hash;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION portal.check_login_rate(text, text), portal.find_login(text),
  portal.create_session(uuid, text), portal.read_session(text), portal.list_session_orgs(text),
  portal.select_session_org(text, uuid), portal.revoke_session(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION portal.check_login_rate(text, text), portal.find_login(text),
  portal.create_session(uuid, text), portal.read_session(text), portal.list_session_orgs(text),
  portal.select_session_org(text, uuid), portal.revoke_session(text) TO portal_app;
