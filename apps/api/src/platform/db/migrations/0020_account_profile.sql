ALTER TABLE portal.users ADD COLUMN display_name text
  CHECK (display_name IS NULL OR (display_name = btrim(display_name) AND char_length(display_name) BETWEEN 2 AND 80));
--> statement-breakpoint
CREATE FUNCTION portal.read_account_profile(session_hash text)
RETURNS TABLE (email text, display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT u.email, u.display_name
  FROM portal.read_session(session_hash) AS s
  JOIN portal.users AS u ON u.id = s.user_id;
$$;
--> statement-breakpoint
CREATE FUNCTION portal.update_account_profile(session_hash text, new_name text)
RETURNS TABLE (email text, display_name text)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
AS $$
  UPDATE portal.users AS u SET display_name = new_name
  FROM portal.read_session(session_hash) AS s
  WHERE u.id = s.user_id AND u.active
  RETURNING u.email, u.display_name;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION portal.read_account_profile(text), portal.update_account_profile(text, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION portal.read_account_profile(text), portal.update_account_profile(text, text) TO portal_app;
