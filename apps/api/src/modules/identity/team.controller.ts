import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import {
  acceptTeamInviteSchema,
  issueTeamInviteSchema,
  orgTeamSchema,
  teamInviteLinkSchema,
  teamInviteListSchema,
  teamRolesUpdateSchema,
  type TeamRole,
} from "@portal/contracts";
import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  ServiceUnavailableException,
} from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { API_ENV, type Env } from "../../env.ts";
import { AdminAccess } from "../../platform/auth/admin-access.ts";
import { digest, requireAdminOrigin, sessionToken } from "../../platform/auth/session.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";
import { appendAudit } from "../audit/index.ts";
import { deliverLocalInvite, localInviteMailEnabled } from "./invite-mail.ts";

const teamAdmins = ["admin_org", "admin"] as const;

function sessionHash(request: FastifyRequest) {
  const token = sessionToken(request);
  return token ? digest(token) : null;
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new BadRequestException("Confira os dados informados.");
  return result.data;
}

function roleArray(roles: readonly TeamRole[]) {
  return sql`ARRAY[${sql.join(
    roles.map((role) => sql`${role}`),
    sql`,`,
  )}]::text[]`;
}

async function teamOperation<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    if (cause instanceof Error && "code" in cause) {
      if (cause.code === "PT400") throw new BadRequestException(cause.message);
      if (cause.code === "PT403") throw new ForbiddenException(cause.message);
      if (cause.code === "PT404") throw new NotFoundException(cause.message);
      if (cause.code === "PT409") throw new ConflictException(cause.message);
    }
    throw error;
  }
}

@Controller("admin/team")
export class AdminTeamController {
  constructor(
    @Inject(AdminAccess) private readonly admin: AdminAccess,
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(API_ENV) private readonly env: Env,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: FastifyRequest) {
    return this.admin.run(request, teamAdmins, async (tx) => {
      const { rows } = await tx.execute(
        sql`select user_id as "userId", email, display_name as "displayName", active, roles
          from portal.list_org_team(${sessionHash(request)})`,
      );
      return orgTeamSchema.parse(rows);
    });
  }

  @Get("invites")
  @Header("Cache-Control", "no-store")
  async invites(@Req() request: FastifyRequest) {
    return this.admin.run(request, teamAdmins, async (tx) => {
      const { rows } = await tx.execute<{
        id: string;
        email: string;
        roles: TeamRole[];
        expiresAt: string;
      }>(
        sql`select id, email, roles, expires_at as "expiresAt"
          from portal.list_team_invites(${sessionHash(request)})`,
      );
      return teamInviteListSchema.parse(
        rows.map((row) => ({ ...row, expiresAt: new Date(row.expiresAt).toISOString() })),
      );
    });
  }

  @Post("invites")
  @Header("Cache-Control", "no-store")
  issue(@Req() request: FastifyRequest, @Body() body: unknown) {
    return this.deliver(request, parse(issueTeamInviteSchema, body));
  }

  @Post("invites/:id/resend")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  resend(@Req() request: FastifyRequest, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.deliver(request, undefined, id);
  }

  private async deliver(
    request: FastifyRequest,
    input?: z.infer<typeof issueTeamInviteSchema>,
    id?: string,
  ) {
    const token = randomBytes(32).toString("base64url");
    const invitation = await teamOperation(() =>
      this.admin.run(request, teamAdmins, async (tx, context) => {
        if (!localInviteMailEnabled(this.env)) {
          throw new ServiceUnavailableException(
            "O envio de convites está disponível com Mailpit na demonstração local.",
          );
        }
        const {
          rows: [invite],
        } = await tx.execute<{ id: string; email: string }>(
          sql`select id, email from portal.issue_team_invite(
          ${sessionHash(request)}, ${input?.email ?? null}, ${input ? roleArray(input.roles) : sql`NULL::text[]`}, ${digest(token)}, ${id ?? null}
        )`,
        );
        if (!invite) throw new Error("Convite sem identificação.");
        await appendAudit(tx, context, {
          objectId: invite.id,
          action: id ? "team.invite.resend" : "team.invite.issue",
          before: null,
          after: null,
        });
        return { ...invite, orgId: context.orgId };
      }),
    );
    try {
      await deliverLocalInvite(this.env, { ...invitation, token });
    } catch {
      throw new BadGatewayException(
        "O convite está registrado, mas o e-mail falhou. Use Reenviar convite.",
      );
    }
    return { id: invitation.id };
  }

  @Delete("invites/:id")
  @HttpCode(204)
  revokeInvite(@Req() request: FastifyRequest, @Param("id", new ParseUUIDPipe()) id: string) {
    return teamOperation(() =>
      this.admin.run(request, teamAdmins, async (tx, context) => {
        await tx.execute(sql`select portal.revoke_team_invite(${sessionHash(request)}, ${id})`);
        await appendAudit(tx, context, {
          objectId: id,
          action: "team.invite.revoke",
          before: null,
          after: null,
        });
      }),
    );
  }

  @Patch("members/:id")
  @HttpCode(204)
  changeRoles(
    @Req() request: FastifyRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.changeMember(request, id, parse(teamRolesUpdateSchema, body).roles);
  }

  @Delete("members/:id")
  @HttpCode(204)
  revokeMember(@Req() request: FastifyRequest, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.changeMember(request, id, null);
  }

  private changeMember(request: FastifyRequest, id: string, roles: TeamRole[] | null) {
    return teamOperation(() =>
      this.admin.run(request, teamAdmins, async (tx, context) => {
        await tx.execute(
          sql`select portal.change_team_member(${sessionHash(request)}, ${id}, ${roles ? roleArray(roles) : sql`NULL::text[]`})`,
        );
        await appendAudit(tx, context, {
          objectId: id,
          action: roles ? "team.member.roles" : "team.member.revoke",
          before: null,
          after: null,
        });
      }),
    );
  }

  @Post("invite/inspect")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  inspect(@Req() request: FastifyRequest, @Body() body: unknown) {
    requireAdminOrigin(request, this.env);
    const input = parse(teamInviteLinkSchema, body);
    return this.readInvitation(request, input);
  }

  private async readInvitation(
    request: FastifyRequest,
    input: z.infer<typeof teamInviteLinkSchema>,
  ) {
    const access = await this.database.access();
    const row = await access.withOrg(input.orgId, async (tx) => {
      const result = await tx.execute<{
        email: string;
        orgName: string;
        existingAccount: boolean;
        signedIn: boolean;
      }>(
        sql`select email, org_name as "orgName", existing_account as "existingAccount", signed_in as "signedIn"
          from portal.inspect_team_invite(${digest(input.token)}, ${sessionHash(request)})`,
      );
      return result.rows[0];
    });
    if (!row)
      throw new NotFoundException(
        "Este convite está indisponível. Solicite um novo à Administração.",
      );
    return row;
  }

  @Post("invite/accept")
  @HttpCode(204)
  @Header("Cache-Control", "no-store")
  async accept(@Req() request: FastifyRequest, @Body() body: unknown) {
    requireAdminOrigin(request, this.env);
    const input = parse(acceptTeamInviteSchema, body);
    const invite = await this.readInvitation(request, input);
    if (invite.existingAccount && !invite.signedIn) {
      throw new ForbiddenException("Entre com a conta do e-mail convidado.");
    }
    const passwordHash =
      !invite.existingAccount && input.password
        ? await hash(input.password, { memoryCost: 19456, timeCost: 2, parallelism: 1 })
        : null;
    const access = await this.database.access();
    await teamOperation(() =>
      access.withOrg(input.orgId, async (tx) => {
        const {
          rows: [accepted],
        } = await tx.execute<{ invite_id: string; accepted_user: string }>(
          sql`select invite_id, accepted_user from portal.accept_team_invite(
          ${digest(input.token)}, ${sessionHash(request)}, ${passwordHash}
        )`,
        );
        if (!accepted) throw new Error("Aceite sem identificação.");
        await appendAudit(
          tx,
          { orgId: input.orgId, userId: accepted.accepted_user, ip: request.ip },
          { objectId: accepted.invite_id, action: "team.invite.accept", before: null, after: null },
        );
      }),
    );
  }
}
