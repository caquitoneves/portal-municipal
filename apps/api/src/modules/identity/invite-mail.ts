import type { Env } from "../../env.ts";
import { defaultAdminOrigin } from "../../platform/auth/session.ts";

export function localInviteMailEnabled(env: Env) {
  return env.NODE_ENV !== "production" && env.SIC_MAILPIT === "1";
}

export async function deliverLocalInvite(
  env: Env,
  invite: { orgId: string; email: string; token: string },
) {
  if (!localInviteMailEnabled(env)) throw new Error("Mailpit local indisponível.");
  const link = new URL("/convite", env.ADMIN_ORIGIN ?? defaultAdminOrigin);
  link.hash = invite.orgId + "." + invite.token;
  const response = await fetch("http://127.0.0.1:8025/api/v1/send", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(2500),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      From: { Email: "acesso@demonstracao.example" },
      To: [{ Email: invite.email }],
      Subject: "[Demonstração] Convite para o Portal Municipal",
      Text: "Aceite seu convite individual em até sete dias.\n\n" + link.href,
    }),
  });
  if (!response.ok) throw new Error("Envio recusado pelo Mailpit.");
}
