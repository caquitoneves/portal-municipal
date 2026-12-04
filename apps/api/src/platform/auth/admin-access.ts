import { ForbiddenException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { API_ENV, type Env } from "../../env.ts";
import { DatabaseService } from "../db/database.service.ts";
import type { OrgRole } from "@portal/contracts";
import { identityQueries } from "../db/identity-queries.ts";
import type { OrgTransaction } from "../db/with-org.ts";
import { digest, requireAdminOrigin, sessionToken } from "./session.ts";

export interface AdminContext {
  orgId: string;
  userId: string;
  role: OrgRole;
  ip: string;
}

@Injectable()
export class AdminAccess {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(API_ENV) private readonly env: Env,
  ) {}

  async run<T>(
    request: FastifyRequest,
    roles: readonly OrgRole[],
    operation: (tx: OrgTransaction, context: AdminContext) => Promise<T>,
  ): Promise<T> {
    if (!["GET", "HEAD"].includes(request.method)) requireAdminOrigin(request, this.env);
    const token = sessionToken(request);
    if (!token) throw new UnauthorizedException("Sessão inválida ou expirada.");
    const tokenHash = digest(token);
    const access = await this.database.access();
    const session = await access.identity.readSession(tokenHash);
    if (!session) throw new UnauthorizedException("Sessão inválida ou expirada.");
    const orgId = session.selectedOrgId;
    const expectedOrg = request.headers["x-portal-org"];
    if (!orgId || !roles.some((role) => session.roles.includes(role))) {
      throw new ForbiddenException("Selecione um órgão em que você tenha o papel necessário.");
    }
    if (expectedOrg !== undefined && expectedOrg !== orgId) {
      throw new ForbiddenException("O órgão ativo mudou. Confira a seleção antes de continuar.");
    }
    return access.withOrg(orgId, async (tx) => {
      const current = await identityQueries(tx).readSession(tokenHash);
      if (!current) throw new UnauthorizedException("Sessão inválida ou expirada.");
      const role = roles.find((candidate) => current.roles.includes(candidate));
      if (current.selectedOrgId !== orgId || !role) {
        throw new ForbiddenException("O vínculo ou papel ativo mudou.");
      }
      return operation(tx, { orgId, userId: current.userId, role, ip: request.ip });
    });
  }
}
