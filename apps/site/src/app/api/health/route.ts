import type { Health } from "@portal/contracts";

export function GET(): Response {
  const corpo: Health = { status: "ok", service: "site" };
  return Response.json(corpo);
}
