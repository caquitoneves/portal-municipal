ALTER TABLE portal.memberships DROP CONSTRAINT memberships_role_check;
--> statement-breakpoint
ALTER TABLE portal.memberships ADD CONSTRAINT memberships_role_check
  CHECK (role IN ('admin', 'editor', 'publicador', 'implantacao', 'sic', 'ouvidor'));
--> statement-breakpoint
CREATE TABLE portal.ombudsman_requests (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  kind text NOT NULL CHECK (kind IN ('complaint', 'report', 'suggestion', 'praise', 'request')),
  protocol text NOT NULL,
  token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  name text CHECK (name IS NOT NULL OR kind = 'report'),
  email text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL,
  deadline date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  extended boolean NOT NULL DEFAULT false,
  answered_at timestamptz,
  history jsonb NOT NULL CHECK (jsonb_typeof(history) = 'array'),
  CHECK ((status = 'open') = (answered_at IS NULL)),
  UNIQUE (org_id, protocol),
  UNIQUE (org_id, token_hash)
);
--> statement-breakpoint
CREATE INDEX ombudsman_org_created_idx ON portal.ombudsman_requests(org_id, created_at DESC);
--> statement-breakpoint
ALTER TABLE portal.ombudsman_requests ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.ombudsman_requests FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.ombudsman_requests TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT ON portal.ombudsman_requests TO portal_app;
--> statement-breakpoint
GRANT UPDATE (deadline, status, extended, answered_at, history) ON portal.ombudsman_requests TO portal_app;
