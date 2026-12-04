import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { accountProfileUpdateSchema } from "@portal/contracts";
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpException,
  Inject,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { API_ENV, type Env } from "../../env.ts";
import {
  defaultAdminOrigin,
  digest,
  requireAdminOrigin,
  sessionCookieName,
  sessionToken,
} from "../../platform/auth/session.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";

const loginSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(256) });
const orgSchema = z.object({ orgId: z.uuid() });
const maxAge = 8 * 60 * 60;
const passwordOptions = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};
let dummyHash: Promise<string> | undefined;

@Controller("admin/session")
export class IdentityController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(API_ENV) private readonly env: Env,
  ) {}

  private setCookie(reply: FastifyReply, token: string, seconds: number): void {
    const secure = (this.env.ADMIN_ORIGIN ?? defaultAdminOrigin).startsWith("https://")
      ? "; Secure"
      : "";
    reply.header(
      "Set-Cookie",
      `${sessionCookieName}=${token}; Max-Age=${seconds}; Path=/api/admin; HttpOnly; SameSite=Strict${secure}`,
    );
  }

  private async sessionView(tokenHash: string) {
    const identity = (await this.database.access()).identity;
    const session = await identity.readSession(tokenHash);
    if (!session) throw new UnauthorizedException("Sessão inválida ou expirada.");
    const { roles, ...identityView } = session;
    const memberships = await identity.listSessionOrgs(tokenHash);
    return {
      ...identityView,
      ...(roles.length > 1 && { roles }),
      orgs: memberships.map(({ roles: orgRoles, ...membership }) => ({
        ...membership,
        ...(orgRoles.length > 1 && { roles: orgRoles }),
      })),
    };
  }

  private async requireLinkedAccount(tokenHash: string): Promise<void> {
    const session = await this.sessionView(tokenHash);
    if (!session.orgs.length) throw new ForbiddenException("Sua conta aguarda liberação.");
  }

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async login(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body() body: unknown,
  ) {
    requireAdminOrigin(request, this.env);
    const input = loginSchema.safeParse(body);
    if (!input.success) throw new BadRequestException("Informe e-mail e senha válidos.");
    const email = input.data.email.toLowerCase();
    const identity = (await this.database.access()).identity;
    if (!(await identity.consumeLoginAttempt(digest(request.ip), digest(email)))) {
      throw new HttpException("Muitas tentativas. Tente novamente mais tarde.", 429);
    }
    const user = await identity.findLogin(email);
    const fallback = await (dummyHash ??= hash(randomBytes(32), passwordOptions));
    const valid = await verify(user?.passwordHash ?? fallback, input.data.password);
    if (!user || !valid) throw new UnauthorizedException("E-mail ou senha inválidos.");

    const token = randomBytes(32).toString("base64url");
    const tokenHash = digest(token);
    if (!(await identity.createSession(user.userId, tokenHash))) {
      throw new UnauthorizedException("E-mail ou senha inválidos.");
    }
    const old = sessionToken(request);
    if (old) await identity.revokeSession(digest(old));
    const session = await this.sessionView(tokenHash);
    const [org] = session.orgs;
    const orgSelected =
      org && session.orgs.length === 1 && (await identity.selectSessionOrg(tokenHash, org.orgId));
    const view = orgSelected ? await this.sessionView(tokenHash) : session;
    this.setCookie(reply, token, maxAge);
    return view;
  }

  @Get()
  @Header("Cache-Control", "no-store")
  async current(@Req() request: FastifyRequest) {
    const token = sessionToken(request);
    if (!token) throw new UnauthorizedException("Sessão inválida ou expirada.");
    return this.sessionView(digest(token));
  }

  @Get("profile")
  @Header("Cache-Control", "no-store")
  async profile(@Req() request: FastifyRequest) {
    const token = sessionToken(request);
    if (!token) throw new UnauthorizedException("Sessão inválida ou expirada.");
    const tokenHash = digest(token);
    await this.requireLinkedAccount(tokenHash);
    const profile = await (await this.database.access()).identity.readAccountProfile(tokenHash);
    if (!profile) throw new UnauthorizedException("Sessão inválida ou expirada.");
    return profile;
  }

  @Patch("profile")
  @Header("Cache-Control", "no-store")
  async updateProfile(@Req() request: FastifyRequest, @Body() body: unknown) {
    requireAdminOrigin(request, this.env);
    const token = sessionToken(request);
    if (!token) throw new UnauthorizedException("Sessão inválida ou expirada.");
    const input = accountProfileUpdateSchema.safeParse(body);
    if (!input.success) throw new BadRequestException("Informe um nome de 2 a 80 caracteres.");
    const tokenHash = digest(token);
    await this.requireLinkedAccount(tokenHash);
    const identity = (await this.database.access()).identity;
    const profile = await identity.updateAccountProfile(tokenHash, input.data.displayName);
    if (!profile) throw new UnauthorizedException("Sessão inválida ou expirada.");
    return profile;
  }

  @Post("org")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async selectOrg(@Req() request: FastifyRequest, @Body() body: unknown) {
    requireAdminOrigin(request, this.env);
    const token = sessionToken(request);
    if (!token) throw new UnauthorizedException("Sessão inválida ou expirada.");
    const selection = orgSchema.safeParse(body);
    if (!selection.success) throw new BadRequestException("Identificador de órgão inválido.");
    const tokenHash = digest(token);
    const identity = (await this.database.access()).identity;
    if (!(await identity.readSession(tokenHash)))
      throw new UnauthorizedException("Sessão inválida ou expirada.");
    if (!(await identity.selectSessionOrg(tokenHash, selection.data.orgId))) {
      throw new ForbiddenException("Usuário sem vínculo com este órgão.");
    }
    return this.sessionView(tokenHash);
  }

  @Post("logout")
  @HttpCode(204)
  @Header("Cache-Control", "no-store")
  async logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    requireAdminOrigin(request, this.env);
    const token = sessionToken(request);
    if (token) await (await this.database.access()).identity.revokeSession(digest(token));
    this.setCookie(reply, "", 0);
  }
}
