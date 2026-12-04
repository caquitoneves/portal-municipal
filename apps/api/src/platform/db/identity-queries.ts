import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import type { OrgRole } from "@portal/contracts";

export function identityQueries(db: Pick<NodePgDatabase, "execute">) {
  return {
    async consumeLoginAttempt(ipHash: string, emailHash: string): Promise<boolean> {
      const { rows } = await db.execute<{ allowed: boolean }>(
        sql`select portal.check_login_rate(${ipHash}, ${emailHash}) as allowed`,
      );
      return rows[0]?.allowed === true;
    },
    async findLogin(email: string) {
      const { rows } = await db.execute<{ userId: string; passwordHash: string }>(
        sql`select user_id as "userId", password_hash as "passwordHash" from portal.find_login(${email})`,
      );
      return rows[0] ?? null;
    },
    async createSession(userId: string, tokenHash: string): Promise<boolean> {
      const { rows } = await db.execute<{ created: boolean }>(
        sql`select portal.create_session(${userId}, ${tokenHash}) as created`,
      );
      return rows[0]?.created === true;
    },
    async readSession(tokenHash: string) {
      const { rows } = await db.execute<{
        userId: string;
        selectedOrgId: string | null;
        role: OrgRole | null;
        roles: OrgRole[];
      }>(
        sql`select user_id as "userId", selected_org_id as "selectedOrgId", role, roles from portal.read_session_membership(${tokenHash})`,
      );
      return rows[0] ?? null;
    },
    async readAccountProfile(tokenHash: string) {
      const { rows } = await db.execute<{ email: string; displayName: string | null }>(
        sql`select email, display_name as "displayName" from portal.read_account_profile(${tokenHash})`,
      );
      return rows[0] ?? null;
    },
    async updateAccountProfile(tokenHash: string, displayName: string) {
      const { rows } = await db.execute<{ email: string; displayName: string }>(
        sql`select email, display_name as "displayName" from portal.update_account_profile(${tokenHash}, ${displayName})`,
      );
      return rows[0] ?? null;
    },
    async listSessionOrgs(tokenHash: string) {
      const { rows } = await db.execute<{
        orgId: string;
        slug: string;
        name: string;
        role: OrgRole;
        roles: OrgRole[];
      }>(
        sql`select org_id as "orgId", slug, name, role, roles from portal.list_session_memberships(${tokenHash})`,
      );
      return rows;
    },
    async selectSessionOrg(tokenHash: string, orgId: string): Promise<boolean> {
      const { rows } = await db.execute<{ selected: boolean }>(
        sql`select portal.select_session_org(${tokenHash}, ${orgId}) as selected`,
      );
      return rows[0]?.selected === true;
    },
    async revokeSession(tokenHash: string): Promise<void> {
      await db.execute(sql`select portal.revoke_session(${tokenHash})`);
    },
  };
}
