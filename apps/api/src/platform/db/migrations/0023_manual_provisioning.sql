-- As rotinas locais de provisionamento usam portal_owner sob o mesmo contexto do órgão.
ALTER POLICY org_scope ON portal.org_modules TO portal_app, portal_owner;
--> statement-breakpoint
ALTER POLICY org_scope ON portal.audit_events TO portal_app, portal_owner;
