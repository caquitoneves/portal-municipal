import { HealthSchema } from "@portal/contracts";
import { describe, expect, it } from "vitest";
import { GET } from "./route.ts";

describe("site: rota de saúde", () => {
  it("GET /api/health responde 200 no formato do contrato", async () => {
    const resposta = GET();

    expect(resposta.status).toBe(200);
    expect(HealthSchema.parse(await resposta.json())).toEqual({ status: "ok", service: "site" });
  });
});
