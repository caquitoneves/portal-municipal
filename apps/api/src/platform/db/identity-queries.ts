import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

export type OrgRole =
  | "admin"
  | "editor"
  | "publicador"
  | "implantacao"
  | "sic"
  | "ouvidor"
  | "diario_responsavel"
  | "protocolo";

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
      }>(
        sql`select user_id as "userId", selected_org_id as "selectedOrgId", role from portal.read_session(${tokenHash})`,
      );
      return rows[0] ?? null;
    },
    async listSessionOrgs(tokenHash: string) {
      const { rows } = await db.execute<{
        orgId: string;
        slug: string;
        name: string;
        role: OrgRole;
      }>(
        sql`select org_id as "orgId", slug, name, role from portal.list_session_orgs(${tokenHash})`,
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
