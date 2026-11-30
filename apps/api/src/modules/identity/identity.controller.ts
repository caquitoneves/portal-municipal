import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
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
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { API_ENV, type Env } from "../../env.ts";
import { DatabaseService } from "../../platform/db/database.service.ts";

const loginSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(256) });
const orgSchema = z.object({ orgId: z.uuid() });
const cookieName = "portal_session";
const maxAge = 8 * 60 * 60;
const defaultOrigin = "http://127.0.0.1:5173";
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const passwordOptions = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};
let dummyHash: Promise<string> | undefined;

function sessionToken(request: FastifyRequest): string | null {
  const cookies = request.headers.cookie?.split(";").map((part) => part.trim()) ?? [];
  const matches = cookies.filter((part) => part.startsWith(`${cookieName}=`));
  const token = matches[0]?.slice(cookieName.length + 1);
  return matches.length === 1 && token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

@Controller("admin/session")
export class IdentityController {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(API_ENV) private readonly env: Env,
  ) {}

  private requireOrigin(request: FastifyRequest): void {
    if (request.headers.origin !== (this.env.ADMIN_ORIGIN ?? defaultOrigin)) {
      throw new ForbiddenException("Origem da requisição inválida.");
    }
  }

  private setCookie(reply: FastifyReply, token: string, seconds: number): void {
    const secure = (this.env.ADMIN_ORIGIN ?? defaultOrigin).startsWith("https://")
      ? "; Secure"
      : "";
    reply.header(
      "Set-Cookie",
      `${cookieName}=${token}; Max-Age=${seconds}; Path=/api/admin; HttpOnly; SameSite=Strict${secure}`,
    );
  }

  private async sessionView(tokenHash: string) {
    const identity = (await this.database.access()).identity;
    const session = await identity.readSession(tokenHash);
    if (!session) throw new UnauthorizedException("Sessão inválida ou expirada.");
    return { ...session, orgs: await identity.listSessionOrgs(tokenHash) };
  }

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async login(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body() body: unknown,
  ) {
    this.requireOrigin(request);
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
    this.setCookie(reply, token, maxAge);
    return session;
  }

  @Get()
  @Header("Cache-Control", "no-store")
  async current(@Req() request: FastifyRequest) {
    const token = sessionToken(request);
    if (!token) throw new UnauthorizedException("Sessão inválida ou expirada.");
    return this.sessionView(digest(token));
  }

  @Post("org")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async selectOrg(@Req() request: FastifyRequest, @Body() body: unknown) {
    this.requireOrigin(request);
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
    this.requireOrigin(request);
    const token = sessionToken(request);
    if (token) await (await this.database.access()).identity.revokeSession(digest(token));
    this.setCookie(reply, "", 0);
  }
}
