import { createHash } from "node:crypto";
import { ForbiddenException } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type { Env } from "../../env.ts";

export const sessionCookieName = "portal_session";
export const defaultAdminOrigin = "http://127.0.0.1:5173";

export function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function requireAdminOrigin(request: FastifyRequest, env: Env): void {
  if (request.headers.origin !== (env.ADMIN_ORIGIN ?? defaultAdminOrigin)) {
    throw new ForbiddenException("Origem da requisição inválida.");
  }
}

export function sessionToken(request: FastifyRequest): string | null {
  const cookies = request.headers.cookie?.split(";").map((part) => part.trim()) ?? [];
  const matches = cookies.filter((part) => part.startsWith(`${sessionCookieName}=`));
  const token = matches[0]?.slice(sessionCookieName.length + 1);
  return matches.length === 1 && token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}
