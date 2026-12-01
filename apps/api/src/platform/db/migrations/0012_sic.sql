ALTER TABLE portal.memberships DROP CONSTRAINT memberships_role_check;
--> statement-breakpoint
ALTER TABLE portal.memberships ADD CONSTRAINT memberships_role_check
  CHECK (role IN ('admin', 'editor', 'publicador', 'implantacao', 'sic'));
--> statement-breakpoint
CREATE TABLE portal.sic_requests (
  id uuid PRIMARY KEY DEFAULT portal.uuid_v7(),
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  protocol text NOT NULL,
  token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  name text NOT NULL,
  email text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL,
  deadline date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed', 'appeal')),
  extended boolean NOT NULL DEFAULT false,
  outcome text CHECK (outcome IN ('granted', 'denied')),
  reason text,
  answered_by uuid,
  appeal_until date,
  appeal_deadline date,
  history jsonb NOT NULL CHECK (jsonb_typeof(history) = 'array'),
  UNIQUE (org_id, protocol),
  UNIQUE (org_id, token_hash)
);
--> statement-breakpoint
CREATE INDEX sic_requests_org_created ON portal.sic_requests(org_id, created_at DESC);
--> statement-breakpoint
ALTER TABLE portal.sic_requests ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.sic_requests FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.sic_requests TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT ON portal.sic_requests TO portal_app;
--> statement-breakpoint
GRANT UPDATE (deadline, status, extended, outcome, reason, answered_by, appeal_until, appeal_deadline, history)
  ON portal.sic_requests TO portal_app;
--> statement-breakpoint
CREATE TABLE portal.org_holidays (
  org_id uuid NOT NULL REFERENCES portal.orgs(id),
  day date NOT NULL,
  PRIMARY KEY (org_id, day)
);
--> statement-breakpoint
ALTER TABLE portal.org_holidays ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE portal.org_holidays FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY org_scope ON portal.org_holidays TO portal_app
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT ON portal.org_holidays TO portal_app;
