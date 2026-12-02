ALTER TABLE portal.memberships DROP CONSTRAINT memberships_role_check;
--> statement-breakpoint
ALTER TABLE portal.memberships ADD CONSTRAINT memberships_role_check
  CHECK (role IN ('admin','editor','publicador','implantacao','sic','ouvidor','diario_responsavel','protocolo'));
--> statement-breakpoint
CREATE TABLE portal.protocol_requests (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  protocol text NOT NULL,
  token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  subject text NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','waiting','granted')),
  opened_at timestamptz NOT NULL,
  due date NOT NULL,
  sector_id uuid NOT NULL,
  sector text NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  FOREIGN KEY (org_id, sector_id) REFERENCES portal.site_entries(org_id, id),
  UNIQUE (org_id, id),
  UNIQUE (org_id, protocol),
  UNIQUE (org_id, token_hash)
);
--> statement-breakpoint
CREATE TABLE portal.protocol_movements (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  org_id uuid NOT NULL,
  request_id uuid NOT NULL,
  sequence integer NOT NULL CHECK (sequence > 0),
  kind text NOT NULL CHECK (kind IN ('opened','forward','request','complement','grant')),
  at timestamptz NOT NULL,
  message text NOT NULL,
  sector_id uuid NOT NULL,
  sector text NOT NULL,
  files jsonb NOT NULL CHECK (jsonb_typeof(files) = 'array'),
  FOREIGN KEY (org_id, request_id) REFERENCES portal.protocol_requests(org_id, id),
  FOREIGN KEY (org_id, sector_id) REFERENCES portal.site_entries(org_id, id),
  UNIQUE (org_id, request_id, sequence)
);
--> statement-breakpoint
CREATE INDEX protocol_inbox_idx ON portal.protocol_requests(org_id, sector_id, status, opened_at DESC);
--> statement-breakpoint
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['protocol_requests', 'protocol_movements']
  LOOP
    EXECUTE format('ALTER TABLE portal.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE portal.%I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('CREATE POLICY org_scope ON portal.%I TO portal_app USING (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid) WITH CHECK (org_id = NULLIF(current_setting(''app.org_id'', true), '''')::uuid)', table_name);
    EXECUTE format('GRANT SELECT, INSERT ON portal.%I TO portal_app', table_name);
  END LOOP;
END;
$$;
--> statement-breakpoint
GRANT UPDATE (status, sector_id, sector, revision) ON portal.protocol_requests TO portal_app;
--> statement-breakpoint
ALTER TABLE portal.audit_events
  ALTER COLUMN actor_id DROP NOT NULL,
  ADD CONSTRAINT audit_event_public_protocol_actor CHECK (
    (actor_id IS NULL) = (action IN ('protocol.opened','protocol.complement'))
  ),
  DROP CONSTRAINT audit_event_publication_fingerprint,
  ADD CONSTRAINT audit_event_publication_fingerprint CHECK (
    (action NOT IN ('site.publish','transparency.publish','gazette.publish','gazette.errata.publish','pncp.simulate',
      'protocol.opened','protocol.forward','protocol.request','protocol.complement','protocol.grant')
      AND published_version IS NULL AND published_hash IS NULL)
    OR (action IN ('site.publish','transparency.publish','gazette.publish','gazette.errata.publish','pncp.simulate',
      'protocol.opened','protocol.forward','protocol.request','protocol.complement','protocol.grant')
      AND published_version IS NOT NULL AND published_version > 0
      AND published_hash IS NOT NULL AND published_hash ~ '^[0-9a-f]{64}$')
  ) NOT VALID;
